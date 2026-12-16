/** Bound chunked requests too; Content-Length is not trusted. */
export async function boundedText(req:Request,maxBytes:number):Promise<string>{
 if(Number(req.headers.get('content-length')??0)>maxBytes)throw new Error('REQUEST_TOO_LARGE');
 const reader=req.body?.getReader();if(!reader)return '';
 const chunks:Uint8Array[]=[];let length=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>maxBytes){await reader.cancel();throw new Error('REQUEST_TOO_LARGE')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}return new TextDecoder().decode(bytes);
}
