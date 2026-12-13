package com.frozeninflames.ppe;
import android.app.Activity;
import android.opengl.GLES20;
import android.opengl.GLSurfaceView;
import android.os.Bundle;
import javax.microedition.khronos.egl.EGLConfig;
import javax.microedition.khronos.opengles.GL10;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
/** Polyglot Procedural native Android shell: procedural SDF raymarch, zero assets. */
public class MainActivity extends Activity {
    @Override protected void onCreate(Bundle b){ super.onCreate(b);
        GLSurfaceView v=new GLSurfaceView(this); v.setEGLContextClientVersion(2);
        v.setRenderer(new Renderer()); setContentView(v); }
    static class Renderer implements GLSurfaceView.Renderer{
        int prog; long t0=System.nanoTime();
        static final String VS="attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
        static final String FS="precision highp float;uniform vec2 r;uniform float t;"
        +"float sd(vec3 p){float s=length(p-vec3(sin(t)*.6,sin(t*1.3)*.3,0.))-.55;"
        +"vec3 q=abs(p-vec3(-sin(t)*.6,-.2,0.))-.35;float b=length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);"
        +"float k=8.;float h=clamp(.5+.5*(b-s)/k,0.,1.);return mix(b,s,h)-k*h*(1.-h);}"
        +"void main(){vec2 uv=(2.*gl_FragCoord.xy-r)/r.y;vec3 ro=vec3(0,0,3.),rd=normalize(vec3(uv,-1.5));"
        +"float d=0.;for(int i=0;i<64;i++){float h=sd(ro+rd*d);if(h<.001||d>8.)break;d+=h;}"
        +"vec3 col=mix(vec3(.02,.05,.12),vec3(.1,.3,.6),uv.y*.5+.5);"
        +"if(d<8.){vec3 p=ro+rd*d;float e=.002;vec3 n=normalize(vec3(sd(p+vec3(e,0,0))-sd(p-vec3(e,0,0)),sd(p+vec3(0,e,0))-sd(p-vec3(0,e,0)),sd(p+vec3(0,0,e))-sd(p-vec3(0,0,e))));"
        +"float dif=max(dot(n,normalize(vec3(.5,.8,.6))),0.);col=mix(vec3(.1,.5,.9),vec3(1.,.35,.1),clamp(p.x*.5+.5,0.,1.))*(.25+.75*dif);}"
        +"gl_FragColor=vec4(col,1.);}";
        int sh(int type,String src){int s=GLES20.glCreateShader(type);GLES20.glShaderSource(s,src);GLES20.glCompileShader(s);return s;}
        public void onSurfaceCreated(GL10 gl,EGLConfig c){prog=GLES20.glCreateProgram();
            GLES20.glAttachShader(prog,sh(GLES20.GL_VERTEX_SHADER,VS));
            GLES20.glAttachShader(prog,sh(GLES20.GL_FRAGMENT_SHADER,FS));
            GLES20.glLinkProgram(prog);}
        public void onSurfaceChanged(GL10 gl,int w,int h){GLES20.glViewport(0,0,w,h);width=w;height=h;}
        int width,height;
        public void onDrawFrame(GL10 gl){GLES20.glUseProgram(prog);
            FloatBuffer fb=ByteBuffer.allocateDirect(32).order(ByteOrder.nativeOrder()).asFloatBuffer();
            fb.put(new float[]{-1,-1,1,-1,-1,1,1,1}).position(0);
            int loc=GLES20.glGetAttribLocation(prog,"p");
            GLES20.glEnableVertexAttribArray(loc);GLES20.glVertexAttribPointer(loc,2,GLES20.GL_FLOAT,false,0,fb);
            GLES20.glUniform2f(GLES20.glGetUniformLocation(prog,"r"),width,height);
            GLES20.glUniform1f(GLES20.glGetUniformLocation(prog,"t"),(System.nanoTime()-t0)/1e9f);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP,0,4);}
    }
}
