"""Clamp exported clip end times: replaced clips to the retarget report's durations, others to the source GLB's."""
import json,struct,sys
def load(p):
    b=bytearray(open(p,'rb').read()); l=struct.unpack('<I',b[12:16])[0]; return b,l,json.loads(b[20:20+l])
src,p,rep=sys.argv[1],sys.argv[2],sys.argv[3]
ob,ol,oj=load(src)
dur={a['name']:max(oj['accessors'][s['input']]['max'][0] for s in a['samplers']) for a in oj['animations']}
for k,v in json.load(open(rep))["clips"].items():
    if isinstance(v,dict): dur[k]=v["duration_s"]
b,l,j=load(p); bs=20+l+8; trimmed=0
for a in j['animations']:
    D=dur[a['name']]
    for i in {s['input'] for s in a['samplers']}:
        acc=j['accessors'][i]; bv=j['bufferViews'][acc['bufferView']]
        off=bs+bv.get('byteOffset',0)+acc.get('byteOffset',0); n=acc['count']
        ts=list(struct.unpack_from('<%df'%n,b,off))
        if ts[-1]>D+1e-5:
            v=D if ts[-2]<D-1e-6 else ts[-2]+1e-5
            struct.pack_into('<f',b,off+4*(n-1),v); acc['max']=[v]; trimmed+=1
        ts=list(struct.unpack_from('<%df'%n,b,off)); assert all(y>x for x,y in zip(ts,ts[1:]))
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
nb=bytearray(b[:12])+struct.pack('<I',len(js))+b'JSON'+js+b[20+l:]; struct.pack_into('<I',nb,8,len(nb)); open(p,'wb').write(nb)
b,l,j=load(p)
bad=[a['name'] for a in j['animations'] if abs(max(j['accessors'][s['input']]['max'][0] for s in a['samplers'])-dur[a['name']])>2e-5]
print("trimmed",trimmed,"duration mismatches",bad)
