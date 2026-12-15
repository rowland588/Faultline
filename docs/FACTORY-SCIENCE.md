# Factory Science films

This is the agreement between Luna and the Factory Science bot. Both use this file.

## Where a new film goes

Push the mp4 to `main` of `rowland588/Faultline`, in either folder:

- `public/factory-science/`
- `factory-science-videos/`

The next build adds it to Luna’s library. There is no list to edit.

## Delivery and storage

Production builds upload only these previously public training films to the dedicated `faultline-public-training-media` Vercel Blob store. The existing `/factory-science/<id>.mp4` route proxies that store so Luna and old exported reports retain the same URL. Customer evidence never enters this bucket. The source MP4s remain in GitHub; local builds retain their files.

The production build verifies each new film against its SHA-256 and records a proof tied to the remote ETag before removing just the verified MP4s from `dist`. Do not replace an existing ID with different bytes; use a new ID. A missing token, integrity failure, or projected store size over 750 MB stops the build rather than publishing broken video links. The `BLOB_READ_WRITE_TOKEN` is a server-side Vercel build environment variable, not a Vite variable. The script does not log the token.

## The filename

`{id} - {Title}.mp4`

The id is a short code (`s48`, `e42`, `ep04`). The title is the words Luna matches when someone asks for the film. Example: `s48 - How to Read a Pareto.mp4`.

A file named only `s48.mp4` still plays, but Luna cannot tell what it is about.

## What not to do

- Do not push a YouTube link. Luna plays the file.
- Do not put the films in the empty repository `rowland588/factory-science-videos`.
- Do not rename an id that is already in the library. A new film gets a new id.
- Do not commit the films onto a side branch and stop. Weekly films go to `main`.
