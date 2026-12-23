// The language the microphone listens for. English everywhere, except the translator which can listen in Czech.
let override: string | null = null;
export const setListenLang = (l: string | null) => {
  override = l;
};
export const listenLang = () => override;
