// The bundler emits each model and texture as a static file and gives back its URL.
declare module '*.glb' {
  const url: string;
  export default url;
}

declare module '*.webp' {
  const url: string;
  export default url;
}
