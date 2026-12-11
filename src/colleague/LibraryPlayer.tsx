import { useLayoutEffect, useRef, useState } from 'react';
import { useBlobSource } from '../lib/useBlobUrl';
import { VideoPlayer } from '../tools/video/VideoPlayer';
import { useBackCloses } from '../ui/backCloses';
import type { KeptMedia } from './mediaLibrary';
import type { LibraryFilm } from './filmLibrary';
import './libraryPlayer.css';

export function LibraryPlayer({ item, onClose }: { item: KeptMedia | LibraryFilm; onClose: () => void }) {
  const [phone] = useState(() => window.matchMedia('(max-width: 760px), (pointer: coarse)').matches);
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = 'kind' in item && item.kind === 'picture';
  const cinema = phone && !picture;
  const { url, state } = useBlobSource(picture ? item.blobKey : null);
  useBackCloses(cinema, onClose);

  useLayoutEffect(() => {
    const el = dialog.current;
    if (!cinema || !el) return;
    el.showModal();
    // Starting from the selection also works when the browser postpones autoplay
    // while the dialog is closed. Native controls remain available if it declines.
    void el.querySelector('video')?.play().catch(() => {});
    return () => {
      el.querySelector('video')?.pause();
      el.close();
    };
  }, [cinema]);

  const video = 'blobKey' in item
    ? <VideoPlayer blobKey={item.blobKey} autoPlay={cinema} aria-label={item.title} />
    : <video src={`/factory-science/${item.id}.mp4`} controls playsInline autoPlay={cinema} aria-label={item.title} />;

  if (cinema) return (
    <dialog ref={dialog} className="luna-film-screen" aria-label={item.title} data-library-play={item.id}
      onCancel={e => { e.preventDefault(); onClose(); }}
      onKeyDown={e => { if (e.key === 'Escape') e.stopPropagation(); }}>
      {video}
      <button className="luna-film-close" type="button" onClick={onClose} aria-label="Close film">Close</button>
    </dialog>
  );
  return (
    <figure className="luna-library-play" data-library-play={item.id}>
      <figcaption><strong>{item.title}</strong> {item.about !== item.title && item.about}</figcaption>
      {picture ? state === 'loading' ? <p>Opening the picture…</p>
        : url ? <img src={url} alt={item.title} /> : <p>That picture is not on this device yet.</p>
        : video}
    </figure>
  );
}
