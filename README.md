# Userscripts

Click an **Install** button below. If you have [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) installed, it opens the install prompt automatically. If you don't have a userscript manager yet, install one first, then click Install again.

Updates are automatic: your userscript manager checks this repo and installs a new version when the script's `@version` changes. You can also click the same button again to update right away.

---
<h2>Reddit Unread Comment Highlighter</h2>
<p>Highlights comments posted since your last visit to a Reddit thread.</p>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/reddit-unread-comment-highlighter.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Reddit Unread Comment Highlighter">
  </a>
</p>
<p>
  <img src="https://files.catbox.moe/fonaku.jpeg" alt="Reddit Unread Comment Highlighter" width="600">
</p>

<h2>Reddit Restore Deleted Posts &amp; Comments</h2>
<p>Brings back deleted and removed posts and comments on Reddit from the <a href="https://arctic-shift.photon-reddit.com/">Arctic Shift</a> archive, in their original spots and looking like normal ones. A small orange dot on the right marks each restored one.</p>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/reddit-restore-deleted.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Reddit Restore Deleted Posts &amp; Comments">
  </a>
</p>

<h2>Reddit Hidden Profile History</h2>
<p>Shows a Reddit user's posts and comments from the <a href="https://arctic-shift.photon-reddit.com/">Arctic Shift</a> archive when their profile is hidden or partly hidden. Adds a community filter and search on every profile.</p>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/reddit-hidden-profile-history.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Reddit Hidden Profile History">
  </a>
</p>

<h2>Discord Member Count</h2>
<p>Shows the total number of people in a channel's member list (all groups added up, e.g. Online + Offline) next to the member list icon in the channel header. Works while the member list is closed: it updates live while the list is open and refreshes every 5 minutes while it is closed. Click the number to show or hide the member list.</p>
<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/discord-member-count.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Discord Member Count">
  </a>
</p>

<h2>Instagram Right-Click Images</h2>
<p>Brings back right-click "Copy image" and "Save image as" on Instagram images.</p>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/instagram-right-click-images.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Instagram Right-Click Images">
  </a>
</p>
<p>
  <img src="https://rycpot.x02.me/i/7u7pIO.png" alt="Instagram Right-Click Images" width="600">
</p>

<h2>YouTube Focus Mode + Full-Sized Theater Mode</h2>
<p>Adds a Focus button that dims everything but the video, and opens videos in a full-sized Theater mode. Also:</p>
<ul>
  <li>Uses MP4/H.264 instead of WebM/VP9/AV1 (up to 1080p60)</li>
  <li>Picks 1080p automatically for videos, playlists and embeds. You can still choose another quality from the gear menu for a single video.</li>
  <li>Shows a 640×360 mini player in the top-right corner when you scroll down to the comments</li>
  <li>Hides related videos</li>
  <li>Adds a screenshot button next to the Autoplay toggle</li>
  <li>Turns off Autoplay (next video)</li>
</ul>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/youtube-focus-mode.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install YouTube Focus Mode + Full-Sized Theater Mode">
  </a>
</p>


<h2>YouTube Comment Search</h2>
<p>Adds a search box to a video's comment section. Press <b>Cmd+S</b> (Mac) or <b>Ctrl+S</b> to jump to it. Results replace the comment list until you clear the search; matches are underlined, timestamps jump the video, and reply threads expand.</p>
<ul>
  <li>Needs your own free <a href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">YouTube Data API v3</a> key. The search box asks for it the first time and saves it in Tampermonkey.</li>
  <li>Search by keywords, <code>/regex/</code>, <code>:creator</code> (comments by the uploader), or <code>global: xyz</code> to search the whole channel.</li>
  <li>Type <code>/key</code> in the search box to change your API key.</li>
  <li>The box takes the place of "Add a comment"; click <b>Comment</b> in the search box to bring the comment box back.</li>
  <li>Downloaded comments are saved for the last 20 videos you searched, so a refresh only fetches new comments (full refresh every 24 hours).</li>
</ul>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/youtube-comment-search.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install YouTube Comment Search">
  </a>
</p>
<p>
  <img src="https://imglink.cc/cdn/J1lEM1KJ2k.png" alt="Youtube+" width="600">
</p>

<h2>Google Images: Open Original</h2>
<p>Adds an <b>Open Image</b> button to the Google Images preview panel that opens the original full-size image in a new tab. It never changes how the panel or the thumbnail grid behave.</p>
<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/google-images-open-original.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Google Images: Open Original">
  </a>
</p>

<h2>Enter = New Line (Claude, ChatGPT, Gemini, DeepSeek)</h2>
<p>In the message box, <b>Enter</b> adds a new line and <b>Cmd/Ctrl+Enter</b> sends. Runs only on Claude, ChatGPT, Gemini and DeepSeek. If a site update ever makes Enter send instead, a small warning appears.</p>
<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/enter-new-line-ai-chats.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Enter = New Line (Claude, ChatGPT, Gemini, DeepSeek)">
  </a>
</p>

<h2>Claude Usage Monitor</h2>
<p>Shows your Claude usage at the bottom of claude.ai's sidebar, below your account name: the 5-hour limit as a percentage with its reset time. Hover or click it for both the 5-hour and 7-day limits and when each resets.</p>
<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/claude-usage-monitor.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Claude Usage Monitor">
  </a>
</p>

<h2>Open in Goodreads</h2>
<p>On Amazon book pages, adds an <b>Open in goodreads</b> button under the product images that opens the same book on Goodreads (matched by ISBN/ASIN). Works on all Amazon country sites.</p>

<p>
  <a href="https://raw.githubusercontent.com/rycpot/userscripts-public/main/open-in-goodreads.user.js">
    <img src="https://img.shields.io/badge/Install-Userscript-4CAF50?style=for-the-badge&logo=tampermonkey&logoColor=white" alt="Install Open in Goodreads">
  </a>
</p>

<h2>WebStore Full-Size Screenshots</h2>
<p>On a Chrome Web Store extension page, click an image to see the extension's gallery images in full uploaded resolution, and use the left/right buttons or arrow keys to move between them.</p>

This one is a bookmarklet, not a userscript, so there's no Install button. To add it:

1. Right-click [webstore-fullsize-screenshots.bookmark.html](https://raw.githubusercontent.com/rycpot/userscripts-public/main/webstore-fullsize-screenshots.bookmark.html) and choose **Save link as…**
2. In Chrome, open the bookmark manager (`Ctrl+Shift+O`, or `Cmd+Option+B` on Mac), click the **⋮** menu at the top right, and choose **Import bookmarks**.
3. Pick the saved file. The bookmark appears in an "Imported" folder; drag it to your bookmarks bar.

To use it, open an extension's page on the Chrome Web Store, click the bookmark once, then click any gallery image. Press `Esc` or click outside the image to close it.
