// Client entry installs the renderer's CSS once; server-side presentation stays DOM/CSS-loader independent.
let styles = "";
export const installSoftPetStyles = (value: string) => {
  styles = value;
};
export const softPetStyles = () => styles;
