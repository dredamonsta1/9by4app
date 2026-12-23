// Sends the browser to another site (SoloSocial's connect page). Its own
// module so tests can stub it: jsdom's window.location can't be spied on.
export const goToExternal = (url) => {
  window.location.href = url;
};
