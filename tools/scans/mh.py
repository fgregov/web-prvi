import gzip,json,struct,numpy as np
import os; A=os.path.join(os.environ.get('SCANS','.'),'pk/ara3d-data/package/assets/')
T={'Float32Array':'<f4','Uint32Array':'<u4','Uint16Array':'<u2','Int16Array':'<i2','Uint8Array':'u1'}
def pack(f):
    b=open(A+f+'.pack','rb').read(); b=gzip.decompress(b) if b[:2]==b'\x1f\x8b' else b
    n=struct.unpack('<I',b[4:8])[0]; j=json.loads(b[8:8+n]); o=b[8+n:]
    return j['meta'],{a['name']:np.frombuffer(o,T[a['type']],a['length'],a['offset']).copy() for a in j['arrays']}
class MH:
    def __init__(s):
        s.meta,s.a=pack('base'); s.tm,s.t=pack('targets'); s.d=[]
        for k in 'xyz': pass
    def target(s,n):
        o,l,q=s.tm['targets'][n]; d=[]
        for k in 'xyz':
            v=(s.t[k+'lo'][o:o+l].astype(np.int64)|(s.t[k+'hi'][o:o+l].astype(np.int64)<<8)); c=np.cumsum(v)&65535; c=np.where(c>32767,c-65536,c); d.append(c*q)
        return np.cumsum(s.t['idx'][o:o+l].astype(np.int64)),np.stack(d,1)
def proxy(n):
    m,a=pack('proxies/'+n); return m,a
def fitproxy(m,a,V):
    r=a['refs'].reshape(-1,3).astype(int); w=a['weights'].reshape(-1,3); o=a['offs'].reshape(-1,3) if 'offs' in a else a['offsets'].reshape(-1,3)
    s=np.array([abs(V[x[0],k]-V[x[1],k])/x[2] for k,x in enumerate(m['scale'])]) if m.get('scale') else np.ones(3)
    # scale is listed for x, y, z
    return (V[r]*w[...,None]).sum(1)+o*s
