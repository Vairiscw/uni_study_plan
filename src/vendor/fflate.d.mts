declare const zip: { unzipSync(data:Uint8Array,options?:{filter:(file:{name:string})=>boolean}):Record<string,Uint8Array>; zipSync(data: Record<string, Uint8Array>): Uint8Array }
export default zip
