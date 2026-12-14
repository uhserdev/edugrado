// pdf.js trae dos versiones: la normal y la "legacy" (compatible con
// tablets y navegadores más viejos). Usamos la legacy; esta línea le dice
// a TypeScript que sus tipos son los mismos que los de la normal.
declare module 'pdfjs-dist/legacy/build/pdf.mjs' {
  export * from 'pdfjs-dist'
}
