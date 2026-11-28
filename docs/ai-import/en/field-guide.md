Document structure:

- `format`: always `"homepage-import/v1"`.
- `meta`: optional, `{ "source": "name of the source", "note": "a note" }`. It does not affect the import.
- `pages`: the list of pages. Each page is one tab on the new-tab page and has a `title` and `widgets`.

`widgets` are laid out automatically in array order. Do not write coordinates, ids or timestamps. Widget types:

- `link`: a single website, shown as an icon tile. `title` and `url` are required.
- `linkGroup`: a titled list of links. `title` and `items` are required. `items` can contain:
  - `link`: a link.
  - `folder`: a drop-down folder. `title` and `children` are required; `children` may only contain `link` and `heading`, and folders cannot be nested.
  - `heading`: a separator heading. It only has a `title` and no link.
- `rss`: an RSS / Atom subscription that shows the latest articles of a feed. `title` and `url` (the feed address, not the website's home page) are required. Zhihu and Bilibili have no official RSS, but their public endpoints can be used: Zhihu Hot List `https://api.zhihu.com/topstory/hot-lists/total?limit=50`, Zhihu Daily `https://news-at.zhihu.com/api/4/news/latest`, Bilibili Popular `https://api.bilibili.com/x/web-interface/popular?ps=30&pn=1`, Bilibili Trending Searches `https://api.bilibili.com/x/web-interface/search/square?limit=30`.
- `clock`, `todo`, `search`, `weather`: built-in widgets (clock, to-do list, search box, weather). Only write `type`; no other fields are needed. If the source data already contains these widgets, keep them as they are.

Optional fields of a link (`link`):

- `icon`: defaults to `auto` (matches a well-known site logo by domain, otherwise uses the site's favicon), so it usually does not need to be written. Other forms: `emoji:📦`, `text:GH` (1 to 2 characters), `url:https://.../logo.png`.
- `color`: accent color, either hex (such as `#4f46e5`) or one of `primary`, `success`, `danger`, `warning`, `info`, `light`, `dark`.
- `openInNewTab`: whether to open in a new tab, defaults to `false`.
- `tags`: an array of tags, used only for search. It can be used to keep the original grouping information.
- `size`: only applies to a standalone `link` on a page: `"S"` (default, 1×1 small tile), `"M"` (2×1 bar) or `"L"` (2×2 large tile).
