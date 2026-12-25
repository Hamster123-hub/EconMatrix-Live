import React from 'react';
import { ExternalLink, Play, Video, Youtube } from 'lucide-react';
import { parseVideoInput } from '../utils/videoUtils';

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
  const rawInput = videoUrl || videoEmbedUrl || '';
  const parsed = parseVideoInput(rawInput);

  const isUploadedOrDirect =
    videoSource === 'upload' ||
    parsed.source === 'upload' ||
    Boolean(parsed.directUrl);

  const isYouTube = videoSource === 'youtube' || parsed.source === 'youtube';
  const embedSrc = parsed.embedUrl || videoEmbedUrl || '';
  const directSrc = parsed.directUrl || videoUrl || '';
  const watchHref = parsed.watchUrl || videoUrl || '';
  const effectivePoster = posterUrl || parsed.thumbnailUrl || undefined;

  if (!rawInput.trim() || (!embedSrc && !directSrc)) {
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

          {isYouTube && watchHref && (
            <a
              href={watchHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-sky-300 hover:text-white font-bold transition"
            >
              <span>Watch on YouTube</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Responsive 16:9 Video Frame */}
        <div className="relative w-full aspect-video bg-black">
          {isUploadedOrDirect && directSrc ? (
            <video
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
              key={embedSrc}
              src={embedSrc}
              title={title}
              className="w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          )}
        </div>
      </div>

      {caption && !compact && (
        <p className="text-xs text-slate-600 mt-2 italic font-sans border-l-2 border-[#0284C7] pl-2.5">
          {caption}
        </p>
      )}
    </div>
  );
};
