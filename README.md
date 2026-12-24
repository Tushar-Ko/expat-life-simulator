# Expat life simulator

A static website: pick a GCC country on the map, enter the salary offered, family size and lifestyle, and see what is left at the end of each month.

Files:
- index.html - the page
- data.json - every cost figure and the pay ranges by job role, with sources and the date it was last checked (edit this to update costs)
- map.json - the map shapes
- favicon.svg - the browser tab icon
- cost-of-living/ - one readable page per city, for people and search engines. Built from data.json, so don't edit these by hand
- tools/build-pages.mjs - builds those pages and sitemap.xml (`node tools/build-pages.mjs`). GitHub runs it after every change to data.json or index.html
- robots.txt, sitemap.xml - tell search engines and AI assistants what to read

No server code, and the city pages are stored ready-made. Any static host (GitHub Pages, Netlify, Cloudflare Pages) can serve this folder as it is.
