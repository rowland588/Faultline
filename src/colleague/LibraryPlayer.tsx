/* Plays a file from the library. A kept picture or video is on this device.
 * A Factory Science film is the file shipped with the app. */
import { useBlobSource } from '../lib/useBlobUrl';
import { VideoPlayer } from '../tools/video/VideoPlayer';
import type { KeptMedia } from './mediaLibrary';
import type { LibraryFilm } from './filmLibrary';

export function LibraryPlayer({ item }: { item: KeptMedia | LibraryFilm }) {
  const blobKey = 'blobKey' in item ? item.blobKey : '';
  const filmId = blobKey ? '' : item.id;
  const kind = 'kind' in item ? item.kind : undefined;
  const { url: picture, state } = useBlobSource(blobKey && kind === 'picture' ? blobKey : null);
  return (
    <figure className="luna-library-play" data-library-play={item.id}>
      <figcaption><strong>{item.title}</strong> {item.about}</figcaption>
      {filmId
        ? <video src={`/factory-science/${filmId}.mp4`} controls playsInline />
        : blobKey && kind === 'video'
          ? <VideoPlayer blobKey={blobKey} controls playsInline />
          : state === 'loading' ? <p>Opening the picture…</p>
            : picture ? <img src={picture} alt={item.title} />
              : <p>That picture is not on this device yet.</p>}
    </figure>
  );
}
