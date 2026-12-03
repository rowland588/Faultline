/* Plays a file from the library. The bytes are on this device. */
import { useBlobSource } from '../lib/useBlobUrl';
import { VideoPlayer } from '../tools/video/VideoPlayer';
import type { KeptMedia } from './mediaLibrary';

export function LibraryPlayer({ item }: { item: KeptMedia }) {
  const { url, state } = useBlobSource(item.kind === 'picture' ? item.blobKey : null);
  return (
    <figure className="luna-library-play" data-library-play={item.id}>
      <figcaption><strong>{item.title}</strong> {item.about}</figcaption>
      {item.kind === 'video'
        ? <VideoPlayer blobKey={item.blobKey} controls playsInline />
        : state === 'loading' ? <p>Opening the picture…</p>
          : url ? <img src={url} alt={item.title} />
            : <p>That picture is not on this device yet.</p>}
    </figure>
  );
}
