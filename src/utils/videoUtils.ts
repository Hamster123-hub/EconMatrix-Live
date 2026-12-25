import { Article } from '../types';

export type VideoSourceType = 'youtube' | 'upload' | 'external';

export interface ParsedVideoInfo {
  isValid: boolean;
  source: VideoSourceType | null;
  videoId: string | null;
  watchUrl: string;
  embedUrl: string;
  directUrl: string;
  thumbnailUrl: string;
  fallbackThumbnailUrl: string;
}

const DIRECT_VIDEO_EXT_REGEX = /\.(mp4|webm|mov|m4v|ogg|ogv)(\?.*)?$/i;

/**
 * Extracts a YouTube 11-character video ID from any standard YouTube URL,
 * youtu.be short link, Shorts, Live, Embed URL, or full <iframe> embed HTML snippet.
 */
export function extractYouTubeId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // If user pasted an <iframe> snippet, extract its src attribute first
  let candidate = trimmed;
  if (trimmed.includes('<iframe')) {
    const srcMatch = trimmed.match(/src=["']([^"']+)["']/i);
    if (srcMatch && srcMatch[1]) {
      candidate = srcMatch[1].trim();
    }
  }

  // Direct 11-char YouTube ID pattern if surrounded by known YouTube URL formats
  const patterns = [
    /(?:youtube\.com\/watch\?[^#\s]*v=|youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube(?:-nocookie)?\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/live\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/v\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const regex of patterns) {
    const match = candidate.match(regex);
    if (match && match[1]) {
      return match[1];
    }
  }

  return null;
}

export function getYouTubeThumbnailUrl(videoId: string, quality: 'hq' | 'maxres' = 'hq'): string {
  if (quality === 'maxres') {
    return `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
  }
  return `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
}

/**
 * Normalizes any pasted YouTube URL, <iframe> snippet, uploaded /uploads/... video path,
 * or direct MP4/WebM/MOV URL into structured playback metadata.
 */
export function parseVideoInput(rawInput?: string | null): ParsedVideoInfo {
  const empty: ParsedVideoInfo = {
    isValid: false,
    source: null,
    videoId: null,
    watchUrl: '',
    embedUrl: '',
    directUrl: '',
    thumbnailUrl: '',
    fallbackThumbnailUrl: '',
  };

  if (!rawInput || typeof rawInput !== 'string') return empty;
  const trimmed = rawInput.trim();
  if (!trimmed) return empty;

  // 1. Check YouTube (URL or <iframe>)
  const ytId = extractYouTubeId(trimmed);
  if (ytId) {
    return {
      isValid: true,
      source: 'youtube',
      videoId: ytId,
      watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
      embedUrl: `https://www.youtube.com/embed/${ytId}?rel=0&modestbranding=1`,
      directUrl: '',
      thumbnailUrl: getYouTubeThumbnailUrl(ytId, 'hq'),
      fallbackThumbnailUrl: `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`,
    };
  }

  // 2. Check local uploaded video path (/uploads/...)
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('uploads/')) {
    const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return {
      isValid: true,
      source: 'upload',
      videoId: null,
      watchUrl: normalized,
      embedUrl: normalized,
      directUrl: normalized,
      thumbnailUrl: '',
      fallbackThumbnailUrl: '',
    };
  }

  // 3. Check direct external video URL (.mp4, .webm, .mov, .m4v, .ogg)
  if (/^https?:\/\//i.test(trimmed) && DIRECT_VIDEO_EXT_REGEX.test(trimmed)) {
    return {
      isValid: true,
      source: 'external',
      videoId: null,
      watchUrl: trimmed,
      embedUrl: trimmed,
      directUrl: trimmed,
      thumbnailUrl: '',
      fallbackThumbnailUrl: '',
    };
  }

  // 4. Generic safe iframe embed src (e.g. Vimeo)
  if (trimmed.includes('<iframe')) {
    const srcMatch = trimmed.match(/src=["'](https:\/\/[^"']+)["']/i);
    if (srcMatch && srcMatch[1]) {
      return {
        isValid: true,
        source: 'external',
        videoId: null,
        watchUrl: srcMatch[1],
        embedUrl: srcMatch[1],
        directUrl: '',
        thumbnailUrl: '',
        fallbackThumbnailUrl: '',
      };
    }
  }

  // 5. Direct https URL fallback (e.g. Vimeo or external embed)
  if (/^https?:\/\/(player\.vimeo\.com|vimeo\.com)\//i.test(trimmed)) {
    const vimeoMatch = trimmed.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    const embedUrl = vimeoMatch ? `https://player.vimeo.com/video/${vimeoMatch[1]}` : trimmed;
    return {
      isValid: true,
      source: 'external',
      videoId: vimeoMatch ? vimeoMatch[1] : null,
      watchUrl: trimmed,
      embedUrl,
      directUrl: '',
      thumbnailUrl: '',
      fallbackThumbnailUrl: '',
    };
  }

  return empty;
}

export function hasArticleVideo(article?: Partial<Article> | null): boolean {
  if (!article) return false;
  return Boolean(
    (article.video_url && article.video_url.trim()) ||
    (article.video_embed_url && article.video_embed_url.trim())
  );
}

export function isVideoStory(article?: Partial<Article> | null): boolean {
  if (!article) return false;
  return article.content_type === 'video' || hasArticleVideo(article);
}

export function getArticleVideoMeta(article?: Partial<Article> | null) {
  if (!article) {
    return {
      hasVideo: false,
      isYouTube: false,
      isUploadedFile: false,
      source: null as VideoSourceType | null,
      videoId: null as string | null,
      embedUrl: '',
      directUrl: '',
      watchUrl: '',
      thumbnailUrl: '',
      duration: '',
      caption: '',
    };
  }

  const raw = article.video_url || article.video_embed_url || '';
  const parsed = parseVideoInput(raw);
  const isUploadedFile =
    article.video_source === 'upload' ||
    parsed.source === 'upload' ||
    Boolean(parsed.directUrl && DIRECT_VIDEO_EXT_REGEX.test(parsed.directUrl));
  const isYouTube = article.video_source === 'youtube' || parsed.source === 'youtube';

  return {
    hasVideo: parsed.isValid || hasArticleVideo(article),
    isYouTube,
    isUploadedFile,
    source: (article.video_source || parsed.source) as VideoSourceType | null,
    videoId: parsed.videoId,
    embedUrl: article.video_embed_url || parsed.embedUrl || raw,
    directUrl: isUploadedFile ? (parsed.directUrl || article.video_url || '') : parsed.directUrl,
    watchUrl: parsed.watchUrl || article.video_url || '',
    thumbnailUrl: article.featured_image_url || parsed.thumbnailUrl || '',
    duration: article.video_duration || '',
    caption: article.video_caption || '',
  };
}
