// SPDX-License-Identifier: AGPL-3.0-or-later
// Single-threaded FP32 implementation of Mortal v4 Brain + DQN (S42).
// Network design by Equim. Each convolution works on eight output channels
// at a time and six tile positions; pad rows to 36 and clear the two ends.
#include <wasm_simd128.h>
#define C 192
#define T 34
#define STRIDE 36
#define N 10843695
static float params[N], obs[1012*T], data[1012*STRIDE+4];
static float residual[C*STRIDE+4], tmp[C*STRIDE+4], feature[1024], head[47];
static const float *cursor;
static const float *take(int count) {
    const float *p = cursor;
    cursor += count;
    return p;
}
float *weights(void){return params;}
float *input(void){return obs;}

// Stable Mish: tanh(softplus(x)) = (e^2x+2e^x)/(e^2x+2e^x+2).
// Range reduction keeps the exponential polynomial in [-ln(2)/2,ln(2)/2].
typedef float V __attribute__((vector_size(16)));
static inline V mish4(V x) {
    V z = (V)wasm_f32x4_pmax((v128_t)x, wasm_f32x4_splat(-40.f));
    z = (V)wasm_f32x4_pmin((v128_t)z, wasm_f32x4_splat(12.f));
    V n = (V)wasm_f32x4_nearest((v128_t)(z*1.44269504f));
    V t = (z-n*0.693359375f)+n*0.00021219444f;
    V y = 1.f+t*(1.f+t*(.5f+t*(.166666667f+t*(.041666667f+t*(.008333333f+t*(.001388889f+t*.000198413f))))));
    V e = y*(V)wasm_i32x4_shl(wasm_i32x4_trunc_sat_f32x4(n+127.f),23);
    V a = e*(e+2.f);
    return x*(a/(a+2.f));
}
static inline V get(const float *p){return (V)wasm_v128_load(p);}
static inline void put(float *p, V x){wasm_v128_store(p,(v128_t)x);}
static inline void activate(float *p,int size){
    for(int i=0;i<size;i+=4) put(p+i,mish4(get(p+i)));
}
static void norm(const float *in,float *out) {
    const float *scale=take(C), *bias=take(C), *mu=take(C), *var=take(C);
    for(int j=0;j<C;j++) {
        float k=scale[j]/__builtin_sqrtf(var[j]+.001f);
        for(int i=0;i<STRIDE;i+=4) put(out+i,mish4((get(in+i)-mu[j])*k+bias[j]));
        out[0]=out[35]=0;
        in+=STRIDE;
        out+=STRIDE;
    }
}
static void conv(const float *restrict in,float *restrict out,int channels,int outputs,int bias) {
    const float *w=take(outputs*channels*3);
    const float *b=bias?take(outputs):0;
    for(int c=0;c<outputs;c+=8) {
        for(int t=0;t<36;t+=6) {
            V lo[6]={0},hi[6]={0};
            const float *k=w;
            for(int j=0;j<channels;j++) {
                const float *r=in+j*STRIDE+t;
                for(int d=0;d<3;d++,k+=8) {
                    V left=get(k),right=get(k+4);
                    #pragma clang loop unroll(full)
                    for(int i=0;i<6;i++) {
                        lo[i] += r[d+i]*left;
                        hi[i] += r[d+i]*right;
                    }
                }
            }
            // The final two columns are padding. Keep stores in each row.
            for(int i=0;i<6 && i+t<T;i++) {
                #pragma clang loop unroll(full)
                for(int j=0;j<4;j++){
                    out[j*STRIDE+t+i+1]=lo[i][j];
                    out[(j+4)*STRIDE+t+i+1]=hi[i][j];
                }
            }
        }
        for(int j=0;j<8;j++) {
            if(b){
                for(int i=0;i<STRIDE;i+=4) put(out+i,mish4(get(out+i)+b[c+j]));
            }
            out[0]=out[35]=0;
            out+=STRIDE;
        }
        w+=channels*24;
    }
}
static void linear(const float *x,float *y,int n,int m) {
    const float *w=take(n*m),*b=take(m);
    for(int j=0;j<m;j++) {
        V s={0};
        for(int i=0;i<n;i+=4) s+=get(x+i)*get(w+i);
        y[j]=(s[0]+s[2])+(s[1]+s[3])+b[j];
        w+=n;
    }
}
__attribute__((import_module("env"), import_name("expf"))) extern float math_exp(float);
static void attention(float *src,float *dst) {
    float avg[C],hi[C],a[C],b[C],buf[12];
    for(int j=0;j<C;j++) {
        const float *x=src+j*STRIDE+1;
        float s=0,h=x[0];
        for(int i=0;i<T;i++){s+=x[i]; if(x[i]>h) h=x[i];}
        avg[j]=s/T; hi[j]=h;
    }
    const float *shared=cursor;
    linear(avg,buf,C,12); activate(buf,12); linear(buf,a,12,C);
    cursor=shared;
    linear(hi,buf,C,12); activate(buf,12); linear(buf,b,12,C);
    for(int j=0;j<C;j++){
        float z=a[j]+b[j];
        float k=1.f/(1.f+math_exp(-z));
        for(int i=0;i<STRIDE;i+=4) put(dst+i,get(dst+i)+get(src+i)*k);
        src+=STRIDE;
        dst+=STRIDE;
    }
}
float *forward(void) {
    cursor=params;
    for(int j=0;j<1012;j++) {
        float *p=data+j*STRIDE;
        p[0]=p[35]=0;
        for(int i=0;i<T;i++) p[i+1]=obs[j*T+i];
    }
    conv(data,residual,1012,C,0);
    for(int i=0;i<40;i++) {
        norm(residual,data);
        conv(data,tmp,C,C,1);
        conv(tmp,data,C,C,0);
        attention(data,residual);
    }
    norm(residual,data);
    conv(data,tmp,C,32,1);
    for(int j=0;j<32;j++)
        for(int i=0;i<T;i++)data[j*T+i]=tmp[j*STRIDE+i+1];
    linear(data,feature,32*T,1024); activate(feature,1024);
    linear(feature,head,1024,47);
    if(cursor!=params+N) __builtin_trap();
    return head;
}
