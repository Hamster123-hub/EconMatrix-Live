import React, { useState, useEffect } from 'react';
import { Article } from '../types';
import { VideoPlayerBox } from './VideoPlayerBox';
import { isVideoStory } from '../utils/videoUtils';
import { translateArticleData, translateCategory } from '../utils/translations';
import { Play, Youtube, Video, ArrowRight, Clock, Calendar, ExternalLink, Film } from 'lucide-react';

interface VideoDeskSectionProps {
  articles: Article[];
  language: 'en' | 'si' | 'ta';
  onSelectArticle: (article: Article) => void;
  onOpenStaffPortal?: () => void;
}

export const VideoDeskSection: React.FC<VideoDeskSectionProps> = ({
  articles,
  language,
  onSelectArticle,
  onOpenStaffPortal,
}) => {
  const videoArticles = articles.filter((a) => a.status === 'published' && isVideoStory(a));
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeVideoId, setActiveVideoId] = useState<number | null>(
    videoArticles[0]?.article_id ?? null
  );

  const filteredVideos = videoArticles.filter((v) =>
    selectedCategory === 'ALL'
      ? true
      : (v.primary_category || '').toUpperCase() === selectedCategory
  );

  const activeVideo =
    filteredVideos.find((v) => v.article_id === activeVideoId) ||
    filteredVideos[0] ||
    null;

  useEffect(() => {
    if (filteredVideos.length > 0 && !filteredVideos.some((v) => v.article_id === activeVideoId)) {
      setActiveVideoId(filteredVideos[0].article_id);
    }
  }, [filteredVideos, activeVideoId]);

  const categories: string[] = [
    'ALL',
    ...Array.from(new Set<string>(videoArticles.map((v) => (v.primary_category || 'ECONOMY').toUpperCase()))),
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0B1E36] text-white p-5 sm:p-7 border-b-4 border-rose-600 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 bg-rose-600 text-white text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-xs">
                <Youtube className="w-3.5 h-3.5" />
                <span>ECON MATRIX TV</span>
              </span>
              <span className="text-[11px] font-mono text-sky-300 uppercase">
                {videoArticles.length} {videoArticles.length === 1 ? 'Broadcast' : 'Broadcasts'} Live
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black uppercase tracking-tight">
              Video News & YouTube Dispatches
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Watch market briefings, central bank policy analyses, executive interviews, and economic video reports directly on Econ Matrix.
            </p>
          </div>

          {categories.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider rounded-xs transition cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-rose-600 text-white shadow-xs'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {cat === 'ALL' ? 'All Videos' : translateCategory(cat, language)}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {filteredVideos.length === 0 ? (
        <div className="bg-white border border-slate-200 p-10 text-center space-y-4 shadow-2xs">
          <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center">
            <Film className="w-7 h-7 text-rose-600" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-lg font-extrabold text-slate-900">No Video Dispatches Published Yet</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              You can link any YouTube video or upload MP4/WebM/MOV video files directly from the Staff Portal Newsroom Desk, and they will appear here and across the Econ Matrix News feed.
            </p>
          </div>
          {onOpenStaffPortal && (
            <button
              type="button"
              onClick={onOpenStaffPortal}
              className="inline-flex items-center gap-2 bg-[#0B1E36] hover:bg-slate-900 text-white font-extrabold text-xs uppercase tracking-wider px-5 py-2.5 rounded-xs cursor-pointer transition shadow-sm"
            >
              <Youtube className="w-4 h-4 text-rose-400" />
              <span>Open Staff Portal to Publish a Video</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Featured Theater Player */}
          {activeVideo && (() => {
            const trActive = translateArticleData(activeVideo, language);
            const pubDate = activeVideo.published_at
              ? new Date(activeVideo.published_at).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
              : 'Recent';
            return (
              <div className="bg-white border border-slate-200 shadow-sm overflow-hidden">
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="lg:col-span-8 bg-black">
                    <VideoPlayerBox
                      videoUrl={activeVideo.video_url}
                      videoEmbedUrl={activeVideo.video_embed_url}
                      videoSource={activeVideo.video_source}
                      posterUrl={activeVideo.featured_image_url}
                      title={trActive.title}
                      duration={activeVideo.video_duration}
                      compact
                    />
                  </div>
                  <div className="lg:col-span-4 p-5 sm:p-6 flex flex-col justify-between bg-slate-50 border-t lg:border-t-0 lg:border-l border-slate-200 space-y-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="bg-[#0284C7] text-white text-[9.5px] font-extrabold uppercase px-2 py-0.5 tracking-wider">
                          {translateCategory(activeVideo.primary_category || 'ECONOMY', language)}
                        </span>
                        {activeVideo.video_source === 'youtube' ? (
                          <span className="bg-rose-600 text-white text-[9.5px] font-black uppercase px-2 py-0.5 tracking-wider inline-flex items-center gap-1">
                            <Youtube className="w-3 h-3" />
                            YOUTUBE
                          </span>
                        ) : (
                          <span className="bg-[#0B1E36] text-amber-300 text-[9.5px] font-black uppercase px-2 py-0.5 tracking-wider inline-flex items-center gap-1">
                            <Video className="w-3 h-3" />
                            UPLOADED VIDEO
                          </span>
                        )}
                      </div>

                      <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                        {trActive.title}
                      </h3>

                      {trActive.deck && (
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed line-clamp-4">
                          {trActive.deck}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] font-mono text-slate-500 pt-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#0284C7]" />
                          {pubDate}
                        </span>
                        {activeVideo.video_duration && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-rose-600" />
                            {activeVideo.video_duration}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-200 flex flex-col gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectArticle(activeVideo)}
                        className="w-full bg-[#0B1E36] hover:bg-slate-900 text-white font-extrabold text-xs uppercase tracking-wider py-2.5 px-4 flex items-center justify-center gap-2 transition cursor-pointer rounded-xs"
                      >
                        <span>Open Full Dispatch, Notes & Comments</span>
                        <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
                      </button>
                      {activeVideo.video_source === 'youtube' && activeVideo.video_url && (
                        <a
                          href={activeVideo.video_url}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px] uppercase tracking-wider py-2 px-4 flex items-center justify-center gap-1.5 transition rounded-xs"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Open Original on YouTube</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Video Library Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-300 pb-2">
              <h3 className="font-extrabold text-sm sm:text-base uppercase tracking-wider text-slate-900">
                All Published Video Dispatches ({filteredVideos.length})
              </h3>
              <span className="text-[11px] font-mono text-slate-500">Click any video to watch now</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredVideos.map((vid) => {
                const trVid = translateArticleData(vid, language);
                const isSelected = activeVideo?.article_id === vid.article_id;
                const pubDate = vid.published_at
                  ? new Date(vid.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                  : 'Recent';

                return (
                  <div
                    key={vid.article_id}
                    className={`group bg-white border transition shadow-2xs hover:shadow-md flex flex-col overflow-hidden rounded-xs ${
                      isSelected ? 'border-rose-600 ring-2 ring-rose-200' : 'border-slate-200 hover:border-[#0284C7]'
                    }`}
                  >
                    <div
                      onClick={() => {
                        setActiveVideoId(vid.article_id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="relative aspect-video bg-slate-900 overflow-hidden cursor-pointer"
                    >
                      <img
                        src={vid.featured_image_url || 'https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=1200&q=80'}
                        alt={trVid.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300 opacity-90"
                      />
                      <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-rose-600/95 group-hover:scale-110 transition flex items-center justify-center shadow-lg border-2 border-white">
                          <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                        </div>
                      </div>
                      <div className="absolute top-2 left-2 flex items-center gap-1">
                        <span className="bg-rose-700 text-white text-[9px] font-black uppercase px-2 py-0.5 tracking-wider rounded-xs shadow-xs">
                          {vid.video_source === 'youtube' ? 'YOUTUBE' : 'VIDEO'}
                        </span>
                        {isSelected && (
                          <span className="bg-amber-400 text-slate-950 text-[9px] font-black uppercase px-2 py-0.5 tracking-wider rounded-xs shadow-xs">
                            NOW PLAYING
                          </span>
                        )}
                      </div>
                      {vid.video_duration && (
                        <span className="absolute bottom-2 right-2 bg-black/85 text-white text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-xs">
                          {vid.video_duration}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between space-y-2.5">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
                          <span className="text-[#0284C7] font-extrabold uppercase">
                            {translateCategory(vid.primary_category || 'ECONOMY', language)}
                          </span>
                          <span>{pubDate}</span>
                        </div>
                        <h4
                          onClick={() => onSelectArticle(vid)}
                          className="font-bold text-sm text-slate-900 group-hover:text-[#0284C7] leading-snug line-clamp-2 cursor-pointer"
                        >
                          {trVid.title}
                        </h4>
                        {trVid.deck && (
                          <p className="text-xs text-slate-600 line-clamp-2">{trVid.deck}</p>
                        )}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveVideoId(vid.article_id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="font-extrabold text-rose-700 hover:text-rose-800 uppercase flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          <span>Play Here</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectArticle(vid)}
                          className="font-bold text-[#0284C7] hover:underline flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Full Story</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface HomeVideoBroadcastStripProps {
  articles: Article[];
  language: 'en' | 'si' | 'ta';
  onSelectArticle: (article: Article) => void;
  onViewAllVideos: () => void;
}

export const HomeVideoBroadcastStrip: React.FC<HomeVideoBroadcastStripProps> = ({
  articles,
  language,
  onSelectArticle,
  onViewAllVideos,
}) => {
  const videoStories = articles.filter((a) => a.status === 'published' && isVideoStory(a)).slice(0, 4);
  if (videoStories.length === 0) return null;

  return (
    <section className="bg-[#0B1E36] text-white border border-slate-800 p-4 sm:p-6 shadow-md rounded-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/80 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 bg-rose-600 rounded-xs shadow-xs">
            <Youtube className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="font-sans font-black text-base sm:text-lg uppercase tracking-wider text-white">
              Econ Matrix Video Desk
            </h2>
            <p className="text-[11px] text-slate-300">
              Latest YouTube briefings & uploaded video dispatches
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onViewAllVideos}
          className="inline-flex items-center gap-1.5 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black uppercase tracking-wider px-3.5 py-1.5 rounded-xs transition cursor-pointer"
        >
          <span>Watch All Videos</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {videoStories.map((vid) => {
          const trVid = translateArticleData(vid, language);
          return (
            <div
              key={vid.article_id}
              onClick={() => onSelectArticle(vid)}
              className="group cursor-pointer bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 hover:border-rose-500/70 transition overflow-hidden rounded-xs flex flex-col"
            >
              <div className="relative aspect-video bg-black overflow-hidden">
                <img
                  src={vid.featured_image_url || 'https://images.unsplash.com/photo-1598899134739-24c46f58b8c0?auto=format&fit=crop&w=1200&q=80'}
                  alt={trVid.title}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-105 transition duration-300 opacity-90"
                />
                <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition flex items-center justify-center">
                  <div className="w-11 h-11 rounded-full bg-rose-600/95 group-hover:scale-110 transition flex items-center justify-center shadow-lg border-2 border-white">
                    <Play className="w-5 h-5 text-white fill-current ml-0.5" />
                  </div>
                </div>
                <span className="absolute top-2 left-2 bg-rose-600 text-white text-[9px] font-black uppercase px-2 py-0.5 tracking-wider rounded-xs">
                  {vid.video_source === 'youtube' ? 'YOUTUBE' : 'VIDEO'}
                </span>
                {vid.video_duration && (
                  <span className="absolute bottom-2 right-2 bg-black/85 text-white text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-xs">
                    {vid.video_duration}
                  </span>
                )}
              </div>
              <div className="p-3 space-y-1.5">
                <div className="text-[9.5px] font-mono uppercase text-sky-400 font-bold">
                  {translateCategory(vid.primary_category || 'ECONOMY', language)}
                </div>
                <h3 className="font-sans font-bold text-sm text-white group-hover:text-amber-300 leading-snug line-clamp-2 transition">
                  {trVid.title}
                </h3>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
