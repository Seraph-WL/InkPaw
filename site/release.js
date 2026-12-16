// Keep unpublished package-manager commands and mirrors out of the installation flow.
// Only enable a channel after checking its public package / signed release.
const RELEASE = {
  mac: {mirror: '', command: ''},
  win: {mirror: '', command: ''}
};
