import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Pause, Play, Video, Youtube } from 'lucide-react';
import { buildYouTubeEmbedUrl, parseVideoInput } from '../utils/videoUtils';

interface VideoPlayerBoxProps {
  videoUrl?: string;
  videoEmbedUrl?: string;
  videoSource?: 'youtube' | 'upload' | 'external';
  posterUrl?: string;
  title?: string;
  caption?: string;
  duration?: string;
  compact?: boolean;
  className?: string;
}

export const VideoPlayerBox: React.FC<VideoPlayerBoxProps> = ({
  videoUrl,
  videoEmbedUrl,
  videoSource,
  posterUrl,
  title = 'Econ Matrix Video Dispatch',
  caption,
  duration,
  compact = false,
  className = '',
}) => {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlayingYT, setIsPlayingYT] = useState(false);

  const rawPrimary = (videoUrl || '').trim();
  const rawSecondary = (videoEmbedUrl || '').trim();
  const parsedPrimary = useMemo(() => parseVideoInput(rawPrimary), [rawPrimary]);
  const parsedSecondary = useMemo(() => parseVideoInput(rawSecondary), [rawSecondary]);
  const parsed = parsedPrimary.isValid ? parsedPrimary : parsedSecondary;

  const isUploadedOrDirect =
    videoSource === 'upload' ||
    parsed.source === 'upload' ||
    Boolean(parsed.directUrl);

  const isYouTube = !isUploadedOrDirect && (videoSource === 'youtube' || parsed.source === 'youtube' || Boolean(parsed.videoId));

  // Always construct a fresh mobile-inline YouTube embed URL with playsinline=1 + origin
  const embedSrc = useMemo(() => {
    if (isYouTube && parsed.videoId) {
      return buildYouTubeEmbedUrl(parsed.videoId);
    }
    return parsed.embedUrl || rawSecondary || '';
  }, [isYouTube, parsed.videoId, parsed.embedUrl, rawSecondary]);

  const directSrc = parsed.directUrl || rawPrimary || '';
  const watchHref = parsed.watchUrl || rawPrimary || '';
  const effectivePoster = posterUrl || parsed.thumbnailUrl || undefined;

  // Ensure legacy iOS Safari & mobile in-app WebView attributes on <video>
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.setAttribute('playsinline', 'true');
    el.setAttribute('webkit-playsinline', 'true');
    el.setAttribute('x5-playsinline', 'true');
  }, [directSrc]);

  // Listen for YouTube IFrame API state updates to keep Play/Pause button synced
  useEffect(() => {
    if (!isYouTube) return;
    setIsPlayingYT(false);

    const handleMessage = (event: MessageEvent) => {
      if (!event.origin || !event.origin.includes('youtube')) return;
      if (iframeRef.current && event.source !== iframeRef.current.contentWindow) return;

      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!data) return;
        const playerState =
          data.event === 'onStateChange'
            ? data.info
            : data.event === 'infoDelivery' && data.info && typeof data.info.playerState === 'number'
            ? data.info.playerState
            : null;

        if (playerState === 1 || playerState === 3) {
          setIsPlayingYT(true);
        } else if (playerState === 0 || playerState === 2 || playerState === -1) {
          setIsPlayingYT(false);
        }
      } catch {
        // Ignore non-JSON messages
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [isYouTube, embedSrc]);

  const registerYouTubeListeners = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'listening' }), '*');
      win.postMessage(
        JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onStateChange'] }),
        '*'
      );
    } catch {
      // Ignore cross-origin timing errors
    }
  };

  const handleToggleInlinePlay = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    const command = isPlayingYT ? 'pauseVideo' : 'playVideo';
    try {
      win.postMessage(JSON.stringify({ event: 'command', func: command, args: [] }), '*');
      setIsPlayingYT((prev) => !prev);
    } catch {
      // Ignore if iframe not ready
    }
  };

  if ((!rawPrimary && !rawSecondary) || (!embedSrc && !directSrc)) {
    return null;
  }

  return (
    <div className={`w-full ${className}`}>
      <div className="bg-[#091527] border border-slate-800 shadow-md overflow-hidden rounded-xs">
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 bg-[#0B1E36] border-b border-slate-800 text-[10px] font-mono uppercase tracking-wider text-slate-200">
          <div className="flex items-center gap-2">
            {isYouTube ? (
              <span className="inline-flex items-center gap-1 bg-rose-600 text-white font-black px-2 py-0.5 rounded-xs">
                <Youtube className="w-3 h-3" />
                <span>YOUTUBE BROADCAST</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 bg-[#0284C7] text-white font-black px-2 py-0.5 rounded-xs">
                <Video className="w-3 h-3" />
                <span>ECON MATRIX VIDEO</span>
              </span>
            )}
            {duration && (
              <span className="text-amber-300 font-bold flex items-center gap-1">
                <Play className="w-2.5 h-2.5 fill-current" />
                {duration}
              </span>
            )}
          </div>

          <span className="text-[9.5px] text-slate-400 hidden sm:inline">
            Inline Player Ready
          </span>
        </div>

        {/* Responsive 16:9 Inline Video Frame */}
        <div className="relative w-full aspect-video bg-black overflow-hidden">
          {isUploadedOrDirect && directSrc ? (
            <video
              ref={videoRef}
              key={directSrc}
              src={directSrc}
              poster={effectivePoster}
              controls
              playsInline
              preload="metadata"
              className="w-full h-full object-contain bg-black"
            >
              Your browser does not support HTML5 video playback.
            </video>
          ) : (
            <iframe
              ref={iframeRef}
              key={embedSrc}
              src={embedSrc}
              title={title}
              onLoad={isYouTube ? registerYouTubeListeners : undefined}
              className="w-full h-full border-0 block"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
        </div>

        {/* Bottom Mobile-Friendly Playback & YouTube Action Bar */}
        {isYouTube && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[#0B1E36] border-t border-slate-800 text-[11px] font-sans">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleInlinePlay}
                className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white font-bold px-2.5 py-1 rounded-xs transition cursor-pointer text-[10.5px] uppercase tracking-wider"
                title={isPlayingYT ? 'Pause video inside page' : 'Play video inside page'}
              >
                {isPlayingYT ? (
                  <>
                    <Pause className="w-3 h-3 fill-current" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play Here</span>
                  </>
                )}
              </button>
              <span className="text-[10px] text-slate-300 font-mono">
                Plays inside website
              </span>
            </div>

            {watchHref && (
              <a
                href={watchHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-sky-300 hover:text-white bg-slate-800/90 hover:bg-slate-700 border border-slate-700 font-bold px-2.5 py-1 rounded-xs transition text-[10.5px]"
              >
                <span>Watch on YouTube</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        )}
      </div>

      {caption && !compact && (
        <p className="text-xs text-slate-600 mt-2 italic font-sans border-l-2 border-[#0284C7] pl-2.5">
          {caption}
        </p>
      )}
    </div>
  );
};
