# Vendored: Mermaid 11.17.2

`mermaid.min.js` is an unmodified copy of `dist/mermaid.min.js` from the npm package [mermaid@11.17.2](https://www.npmjs.com/package/mermaid/v/11.17.2) (MIT license, see `LICENSE`). npm integrity: `sha512-V6K3C8EBdEsPFZXSKMJe6ppQOENxuHARr9GvHX4hh47lAbhMRD9qf4oEK7LoaRQxULMa80/qt5gHO73aCleBBg==`.

It is used only by the documentation website to draw the `mermaid` diagrams in the Markdown files, and is loaded only on pages that contain a diagram. Learners never run it, and GitHub renders the same diagrams with its own copy of Mermaid. To upgrade, replace the file, update the version and hash here and in `tools/build-site.mjs`, rebuild the site and run `node tools/check-diagrams.mjs`.
