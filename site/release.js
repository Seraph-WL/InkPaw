// Replace a url with an attachment-serving CDN link, or set mirror as a fallback.
const RELEASE = {
  version: '',
  mac: {
    url: 'https://github.com/Seraph-WL/InkPaw/releases/latest/download/InkPaw-macOS.dmg',
    archive: 'https://github.com/Seraph-WL/InkPaw/releases/latest/download/InkPaw-macOS.zip',
    mirror: '', command: '', filename: 'InkPaw-macOS.dmg', archiveName: 'InkPaw-macOS.zip'
  },
  win: {
    url: 'https://github.com/Seraph-WL/InkPaw/releases/latest/download/InkPaw-Windows-x64-setup.exe',
    portable: 'https://github.com/Seraph-WL/InkPaw/releases/latest/download/InkPaw-Windows-x64.zip',
    mirror: '', command: '', filename: 'InkPaw-Windows-x64-setup.exe', archiveName: 'InkPaw-Windows-x64.zip'
  },
  checksums: 'https://github.com/Seraph-WL/InkPaw/releases/latest/download/SHA256SUMS',
  releasesPage: 'https://github.com/Seraph-WL/InkPaw/releases'
};
if (typeof module !== 'undefined') module.exports = RELEASE;
