// Vitest (through Vite) imports a file's text with `?raw`. Tests use it to render the real
// country templates without file I/O in the domain layer (Art. V.3, F70).
declare module "*.html?raw" {
  const text: string;
  export default text;
}
