# Factory Science films

This is the agreement between Luna and the Factory Science bot. Both use this file.

## Where a new film goes

Push the mp4 to `main` of `rowland588/Faultline`, in either folder:

- `public/factory-science/`
- `factory-science-videos/`

The next build adds it to Luna’s library. There is no list to edit.

## The filename

`{id} - {Title}.mp4`

The id is a short code (`s48`, `e42`, `ep04`). The title is the words Luna matches when someone asks for the film. Example: `s48 - How to Read a Pareto.mp4`.

A file named only `s48.mp4` still plays, but Luna cannot tell what it is about.

## What not to do

- Do not push a YouTube link. Luna plays the file.
- Do not put the films in the empty repository `rowland588/factory-science-videos`.
- Do not rename an id that is already in the library. A new film gets a new id.
- Do not commit the films onto a side branch and stop. Weekly films go to `main`.
