/** Minimal, typed ABI bridge for the pinned wasm-bindgen build. */
export function instantiateVerifier(bytes:BufferSource){
 type Exports={memory:WebAssembly.Memory;__wbindgen_malloc:(size:number,align:number)=>number;__wbindgen_free:(ptr:number,len:number,align:number)=>void;__wbindgen_externrefs:WebAssembly.Table;__wbindgen_start:()=>void;crash:(...args:number[])=>number;commitment:(ptr:number,len:number)=>[number,number]};
 let wasm:Exports;const encoder=new TextEncoder(),decoder=new TextDecoder();
 const read=(p:number,n:number)=>decoder.decode(new Uint8Array(wasm.memory.buffer,p,n));
 const imports={'./aviator_verifier_bg.js':{
  __wbg_Error_208446807d0d1e30:(p:number,n:number)=>new Error(read(p,n)),
  __wbindgen_init_externref_table:()=>{const t=wasm.__wbindgen_externrefs;[undefined,null,true,false].forEach((v,i)=>t.set(1024+i,v));t.set(0,undefined)}
 }};
 wasm=new WebAssembly.Instance(new WebAssembly.Module(bytes),imports).exports as unknown as Exports;wasm.__wbindgen_start();
 const pass=(text:string):[number,number]=>{const value=encoder.encode(text);const p=wasm.__wbindgen_malloc(value.length,1);new Uint8Array(wasm.memory.buffer,p,value.length).set(value);return[p,value.length]};
 return {crash:(server:string,c1:string,c2:string,c3:string,studio:boolean)=>wasm.crash(...pass(server),...pass(c1),...pass(c2),...pass(c3),Number(studio)),commitment:(server:string)=>{const [p,n]=wasm.commitment(...pass(server));try{return read(p,n)}finally{wasm.__wbindgen_free(p,n,1)}}};
}
