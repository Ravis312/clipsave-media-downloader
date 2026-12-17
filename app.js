const API_BASE = '/api';
const acceptedHosts = ['instagram.com','youtube.com','youtu.be','x.com','twitter.com','facebook.com','fb.watch','pinterest.com','pin.it'];
const urlInput = document.querySelector('#media-url');
const fetchButton = document.querySelector('#fetch-button');
const clipboardToggle = document.querySelector('#clipboard-toggle');
const clipboardStatus = document.querySelector('#clipboard-status');
const message = document.querySelector('#form-message');
const results = document.querySelector('#results');
const list = document.querySelector('#quality-list');
const tabs = [...document.querySelectorAll('.format-tab')];
let activeAsset = null;
let currentType = 'video';
let clipboardReadRunning = false;
let clipboardMonitoring = false;
let clipboardPoll = null;
let lastAutoUrl = '';
let autoExtractRunning = false;

function platformFromUrl(value) {
  try {
    const host = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
    if (!acceptedHosts.some(x => host === x || host.endsWith(`.${x}`))) return null;
    if (host.includes('instagram')) return 'Instagram';
    if (host.includes('youtube') || host === 'youtu.be') return 'YouTube';
    if (host === 'x.com' || host === 'twitter.com') return 'X';
    if (host.includes('facebook') || host === 'fb.watch') return 'Facebook';
    return 'Pinterest';
  } catch { return null; }
}
function showMessage(text) { message.textContent = text; message.classList.add('show'); }
function clearMessage() { message.textContent = ''; message.classList.remove('show'); }
function apiError(response, data) {
  if ([404, 405, 501].includes(response.status)) {
    return new Error('The webpage received your link, but its media service is not connected yet. Format options need that service to be set up.');
  }
  return new Error(data.message || `Request failed (${response.status}).`);
}
function prettySize(bytes) {
  if (bytes == null) return '';
  const units = ['B','KB','MB','GB']; let n = Number(bytes), i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n >= 10 || i === 0 ? n.toFixed(0) : n.toFixed(1)} ${units[i]}`;
}
function qualityScore(f) {
  if (f.height != null && Number.isFinite(Number(f.height))) return Number(f.height);
  const resolution = String(f.resolution || f.label || f.quality || '').toLowerCase();
  const k = resolution.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (k) return Number(k[1]) * 1000;
  const px = resolution.match(/(\d{3,4})\s*p?/);
  if (px) return Number(px[1]);
  return Number(f.bitrate || f.qualityRank || 0);
}
function sortFormats(formats) {
  return [...formats].sort((a,b) => qualityScore(b) - qualityScore(a));
}
function renderFormats() {
  if (!activeAsset) return;
  const formats = sortFormats((activeAsset.formats || []).filter(f => f.type === currentType));
  list.replaceChildren();
  document.querySelector('#empty-formats').hidden = formats.length > 0;
  document.querySelector('#quality-count').textContent = `${formats.length} AVAILABLE ${currentType.toUpperCase()} FORMATS`;
  for (const format of formats) {
    const row = document.createElement('div'); row.className = 'quality-row';
    const badge = document.createElement('div'); badge.className = 'quality-badge'; badge.textContent = format.label || format.quality || (format.height ? `${format.height}p` : currentType.toUpperCase());
    const copy = document.createElement('div'); copy.className = 'quality-copy';
    const title = document.createElement('div'); title.className = 'quality-title'; title.textContent = format.description || format.label || format.quality || 'Original quality';
    const meta = document.createElement('div'); meta.className = 'quality-meta';
    meta.textContent = [format.codec, format.bitrate ? `${format.bitrate} kbps` : '', format.sizeBytes != null ? prettySize(format.sizeBytes) : ''].filter(Boolean).join(' · ') || (currentType === 'image' ? 'Image file' : 'Best available source');
    copy.append(title,meta);
    const button = document.createElement('button'); button.className = 'download-button'; button.textContent = '↓ Download';
    button.addEventListener('click', () => downloadFormat(format, button));
    row.append(badge,copy,button); list.append(row);
  }
}
async function extract({automatic = false} = {}) {
  clearMessage();
  const value = urlInput.value.trim();
  const platform = platformFromUrl(value);
  if (!value) { if (!automatic) showMessage('Paste a link first.'); return; }
  if (!platform) { if (!automatic) showMessage('Enter a valid link from Instagram, YouTube, X, Facebook, or Pinterest.'); return; }
  fetchButton.disabled = true; fetchButton.querySelector('span:first-child').textContent = 'Checking link…';
  results.hidden = true;
  try {
    const response = await fetch(`${API_BASE}/extract`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:value,platform})});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw apiError(response, data);
    if (!Array.isArray(data.formats)) throw new Error('The media service returned no format list.');
    activeAsset = data;
    document.querySelector('#result-platform').textContent = platform;
    const summary = document.querySelector('#media-summary'); summary.replaceChildren();
    if (data.thumbnailUrl) { const img = document.createElement('img'); img.className='media-thumb'; img.src=data.thumbnailUrl; img.alt=''; summary.append(img); }
    else { const thumb=document.createElement('div'); thumb.className='media-thumb'; thumb.textContent='▶'; summary.append(thumb); }
    const info=document.createElement('div'); info.className='media-info';
    const title=document.createElement('div'); title.className='media-title'; title.textContent=data.title || 'Media from your link';
    const subtitle=document.createElement('div'); subtitle.className='media-subtitle'; subtitle.textContent=[data.duration, data.author].filter(Boolean).join(' · ') || 'Choose an available format below';
    info.append(title,subtitle); summary.append(info);
    results.hidden = false; renderFormats(); results.scrollIntoView({behavior:'smooth',block:'start'});
  } catch (error) {
    showMessage(error.message === 'Failed to fetch' ? 'Downloader service is not connected yet. Configure the API described in README.md to enable link extraction.' : error.message);
  } finally {
    fetchButton.disabled = false; fetchButton.querySelector('span:first-child').textContent = 'Find available media';
  }
}
async function downloadFormat(format, button) {
  button.disabled = true; button.textContent = 'Preparing…';
  try {
    const response = await fetch(`${API_BASE}/download`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({assetId:activeAsset.id,formatId:format.id})});
    if (!response.ok) { const data=await response.json().catch(()=>({})); throw apiError(response, data); }
    const blob=await response.blob(); const disposition=response.headers.get('Content-Disposition') || '';
    const match=disposition.match(/filename\*?=(?:UTF-8''|\")?([^\";]+)/i);
    const filename=match ? decodeURIComponent(match[1].replace(/"/g,'')) : `clipsave-${format.id}`;
    const link=document.createElement('a'); link.href=URL.createObjectURL(blob); link.download=filename; link.click(); URL.revokeObjectURL(link.href);
    button.textContent='Saved ✓'; setTimeout(()=>{button.textContent='↓ Download';button.disabled=false;},1800);
  } catch(error) { showMessage(error.message === 'Failed to fetch' ? 'Downloader service is not connected yet. Configure the API described in README.md.' : error.message); button.textContent='↓ Download'; button.disabled=false; }
}
document.querySelector('#fetch-button').addEventListener('click',extract);
urlInput.addEventListener('keydown',e=>{if(e.key==='Enter')extract();});
document.querySelector('#clear-button').addEventListener('click',()=>{urlInput.value='';clearMessage();results.hidden=true;urlInput.focus();});
async function handleCandidateLink(candidate, {automatic = false} = {}) {
  const value = String(candidate || '').trim();
  if (!platformFromUrl(value)) return false;
  if (value === lastAutoUrl && !results.hidden) return true;
  urlInput.value = value;
  lastAutoUrl = value;
  clearMessage();
  if (automatic) {
    message.textContent = 'Copied link found — loading available formats…';
    message.classList.add('show');
  }
  if (autoExtractRunning) return true;
  autoExtractRunning = true;
  try { await extract({automatic}); }
  finally { autoExtractRunning = false; }
  return true;
}
function showClipboardStatus(text) { clipboardStatus.textContent = text; }
function beginClipboardPolling() {
  if (clipboardPoll) clearInterval(clipboardPoll);
  clipboardPoll = setInterval(() => checkClipboard(), 1400);
  checkClipboard();
}
function stopClipboardPolling(messageText) {
  clipboardMonitoring = false;
  if (clipboardPoll) clearInterval(clipboardPoll);
  clipboardPoll = null;
  try { localStorage.removeItem('clipsave-clipboard-enabled'); } catch {}
  clipboardToggle.textContent = 'Enable auto-detect';
  showClipboardStatus(messageText);
}
async function checkClipboard({allowFocusedInput = false} = {}) {
  if (!clipboardMonitoring || clipboardReadRunning || !navigator.clipboard?.readText) return;
  if (document.hidden || (!allowFocusedInput && document.activeElement === urlInput)) return;
  clipboardReadRunning = true;
  try {
    const copied = (await navigator.clipboard.readText()).trim();
    if (copied && copied !== urlInput.value.trim()) await handleCandidateLink(copied, {automatic:true});
  } catch {
    stopClipboardPolling('Clipboard access was blocked. Use Paste or share the link from the source app.');
  } finally { clipboardReadRunning = false; }
}
async function enableClipboardMonitoring() {
  if (!navigator.clipboard?.readText || !window.isSecureContext) {
    showClipboardStatus('This browser blocks clipboard monitoring. Use Paste or share the link to ClipSave.');
    return;
  }
  clipboardToggle.disabled = true;
  try {
    // The button click gives the browser the user gesture it requires to request clipboard permission.
    const copied = (await navigator.clipboard.readText()).trim();
    clipboardMonitoring = true;
    try { localStorage.setItem('clipsave-clipboard-enabled', 'true'); } catch {}
    clipboardToggle.textContent = 'Auto-detect is on';
    showClipboardStatus('Enabled. Copy a supported link, then return to this page.');
    if (copied && platformFromUrl(copied)) await handleCandidateLink(copied, {automatic:true});
    beginClipboardPolling();
  } catch {
    stopClipboardPolling('Clipboard permission was blocked. Use Paste or share the link from the source app.');
  } finally { clipboardToggle.disabled = false; }
}
clipboardToggle.addEventListener('click', () => {
  if (clipboardMonitoring) {
    stopClipboardPolling('Auto-detect is off. You can enable it again any time.');
  } else {
    enableClipboardMonitoring();
  }
});
urlInput.addEventListener('paste', event => {
  const pasted = event.clipboardData?.getData('text') || '';
  setTimeout(() => handleCandidateLink(pasted), 0);
});
document.querySelector('#paste-button').addEventListener('click',async()=>{
  try {
    const copied = (await navigator.clipboard.readText()).trim();
    if (!copied) return showMessage('Your clipboard is empty. Copy a supported link first.');
    const handled = await handleCandidateLink(copied);
    if (!handled) { urlInput.value = copied; urlInput.focus(); showMessage('Copied text is not a supported social media link.'); }
  } catch { showMessage('Clipboard access is blocked. Paste the link into the box instead.'); }
});
tabs.forEach(tab=>tab.addEventListener('click',()=>{currentType=tab.dataset.type;tabs.forEach(t=>{const selected=t===tab;t.classList.toggle('active',selected);t.setAttribute('aria-selected',String(selected));});renderFormats();}));
const dialog=document.querySelector('#help-dialog');
document.querySelector('#help-button').addEventListener('click',()=>dialog.showModal());
document.querySelector('#close-dialog').addEventListener('click',()=>dialog.close());
document.querySelector('#got-it').addEventListener('click',()=>dialog.close());
function getSharedLink() {
  const params = new URLSearchParams(location.search);
  const shared = params.get('url') || params.get('text') || '';
  if (!shared) return '';
  if (platformFromUrl(shared)) return shared;
  const match = shared.match(/https?:\/\/[^\s<>]+/i);
  return match?.[0]?.replace(/[),.;]+$/, '') || '';
}
window.addEventListener('load', () => {
  const shared = getSharedLink();
  if (shared) {
    history.replaceState({}, '', location.pathname);
    handleCandidateLink(shared, {automatic:true});
  } else {
    // Browsers may allow clipboard reads after a prior grant; otherwise they reject this silently.
    setTimeout(() => checkClipboard(), 250);
  }
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>{});
});
window.addEventListener('focus', () => checkClipboard());
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkClipboard(); });
if (navigator.clipboard?.addEventListener) navigator.clipboard.addEventListener('clipboardchange', () => checkClipboard());
try {
  if (localStorage.getItem('clipsave-clipboard-enabled') === 'true') {
    clipboardMonitoring = true;
    clipboardToggle.textContent = 'Auto-detect is on';
    showClipboardStatus('Enabled. Copy a supported link, then return to this page.');
    beginClipboardPolling();
  }
} catch {}
