'use client'

import type { CSSProperties } from 'react'
import { cn, drivePreviewUrl, videoThumbnailUrl } from '@/lib/utils'
import { postEmbedSrc } from '@/lib/video-playback'

interface Props {
  url: string
  title: string
  className?: string
  style?: CSSProperties
}

export function TaskVideoPlayer({ url, title, className, style }: Props) {
  const embedSrc = url.includes('drive.google.com') ? drivePreviewUrl(url) : postEmbedSrc(url)
  if (embedSrc) {
    return (
      <iframe
        key={url}
        src={embedSrc}
        title={title}
        className={cn('border-0', className)}
        style={style}
        allow="autoplay; encrypted-media; fullscreen"
        allowFullScreen
      />
    )
  }
  if (embedSrc === null) {
    return (
      <div className={cn('flex flex-col items-center justify-center gap-3 bg-black p-6 text-center text-sm text-white/80', className)} style={style}>
        <p>Link này không xem trực tiếp tại đây được.</p>
        <a href={url} target="_blank" rel="noopener noreferrer" className="font-semibold text-white underline">
          Mở bài gốc
        </a>
      </div>
    )
  }
  return (
    <video
      key={url}
      src={url}
      poster={videoThumbnailUrl(url) ?? undefined}
      aria-label={title}
      controls
      playsInline
      preload="metadata"
      className={cn('bg-black object-contain', className)}
      style={style}
    />
  )
}
