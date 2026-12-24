// Keep film, cache and viewer names in step with the desktop build.
// When reviewing a signed Mac bundle, prefer its version to the worktree.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const web=process.env.INKPAW_TEST_WEB;
const info=web&&path.resolve(web,'../../Info.plist');
const bundle=info&&fs.existsSync(info)&&fs.readFileSync(info,'utf8')
  .match(/<key>InkPawDisplayVersion<\/key>\s*<string>([^<]+)<\/string>/);
const version=bundle?bundle[1]:require('../../../companion/win/package.json').version;
const build=version.match(/-dev\.(\d+)$/)?.[1]||version;
if(!/^[\d.]+$/.test(build))throw Error('Unexpected desktop version '+version);

module.exports={
  version,build,
  posture:'posture-'+build, acting:'acting-'+build,
  marker:'inkpaw-watch-'+build,
  template(){
    return fs.readFileSync(path.join(__dirname,'watch-template.html'),'utf8')
      .replace('__WATCH_MARKER__',this.marker).replace('__WATCH_VERSION__',version);
  },
  cache:'watch-'+build+'.json',
  movie:(number,id)=>'InkPaw-'+build+'-'+number+'-'+id+'.mp4'
};
