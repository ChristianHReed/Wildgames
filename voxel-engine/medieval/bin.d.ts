/** build.mjs puts .bin files into the page as bytes */
declare module "*.bin" { const bytes: Uint8Array; export default bytes; }
