// A painted sky behind a case study's hero picture (canvas.cs-sky): soft clouds drifting on a
// slow wind through sky blue, lit gold where they're thick, their edges breaking into tufts and
// small puffs flaking off downwind, drifting away and dissolving. All out of focus, as if seen
// through frosted glass. Two small WebGL passes: the first paints it into a tiny image about
// 144 pixels wide; the second enlarges it through a soft blur, so nothing in it has an edge,
// and adds a fine, still grain at full size. Drawn at most 30 frames a second, held while the page scrolls, and only while
// on screen; reduced motion gets one still frame. Without WebGL, the figure's CSS gradient
// (plain sky blue) shows.
(function () {
  var VERT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  var HASH = 'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}';

  var PAINT = [
    'precision highp float;',
    'uniform vec2 R;uniform float T,M;',   // M, the motion: 0 clouds on the wind, 1 clouds that move like a lava lamp
    HASH,
    'float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);',   // quintic: no creases
    '  return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y);}',
    'float soft(vec2 p){float v=0.,a=.55;mat2 m=mat2(1.6,1.2,-1.2,1.6);',
    '  for(int i=0;i<3;i++){v+=a*n(p);p=m*p;a*=.45;}return v/.9;}',
    // Clouds: eight wide, flat bodies drifting right on the wind (wrapping well off the frame),
    // bobbing and breathing a little. Five keep their height; the last three come in low from
    // the bottom left and rise as they cross. Overlaps join, never pile up: the density is
    // the union of the shapes (1 − Π(1 − g)), so two clouds meeting make one wider cloud, not a
    // bigger, brighter mass. Each sheds three puffs from its downwind edge: a puff
    // breaks off, drifts away faster than its cloud, rises a touch, shrinks and dissolves, and
    // another breaks off in its place. With M at 1 (data-motion="mix") the clouds move like a
    // lava lamp: they rise and sink across much of the frame (75–125s), sway, drift on the wind at
    // half the pace, breathe more deeply and are rounder, so the ones that meet melt together.
    'float clouds(vec2 p,float T,float ar){float v=0.,L=ar+2.;',
    '  for(int i=0;i<8;i++){float k=float(i),a=fract(k*.618+.2),b=fract(k*.382+.7);',
    '    float X=a*L+T*(.03+.02*b)*mix(1.,.45,M)+M*.25*sin(T*(.05+.04*a)+k*2.4);',
    '    float cx=mod(X,L)-1.,rise=(cx+1.)/L;',
    '    vec2 c=vec2(cx,mix(.12+.76*b,-.12+.12*b+.45*rise,step(4.5,k))+mix(.05,.3,M)*sin(T*mix(.1+.05*a,.05+.03*a,M)+k));',
    '    vec2 s=mix(vec2(.27+.1*a,.12+.05*b),vec2(.24+.08*a,.17+.06*b),M)*(1.+mix(.08,.18,M)*sin(T*(.3+.2*b)+k*3.));',
    '    vec2 d=(p-c)/s;v=1.-(1.-v)*(1.-exp(-dot(d,d)));',
    '    for(int j=0;j<3;j++){float m=float(j);',
    '      float f=fract(T*(.05+.03*fract(m*.7+a))+m*.33+a);',          // each puff's life, 0 → 1
    '      float ox=X+s.x*(.55+.45*fract(m*.53+b))+f*.45;',
    '      vec2 o=vec2(mod(ox,L)-1.,c.y+s.y*(1.6*(m/2.)-.8+.3*fract(m*.29+a))+f*.12);',
    '      float r=(.07+.04*fract(m*.41+b))*(1.-.5*f);',
    '      vec2 e=(p-o)/vec2(1.9,1.);v=1.-(1.-v)*(1.-exp(-dot(e,e)/(r*r))*smoothstep(0.,.15,f)*(1.-f)*.85);}',   // thin wisps, stretched by the wind
    '  }return v;}',
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/R;',                      // 0–1, y up
    '  float ar=R.x/R.y;',
    '  vec2 p=vec2(uv.x*ar,uv.y);',
    '  float t=T*.06;',
    '  vec2 q=vec2(soft(p*.8+vec2(0.,t)),soft(p*.8+vec2(5.2,1.3)-t*.8));',
    '  vec2 w=vec2(soft(p*.7+1.3*q+vec2(1.7,9.2)+t*.6),soft(p*.7+1.3*q+vec2(8.3,2.8)-t*.5));',
    // The sky: the homepage Betterment slide's soft blue, pale at the top (#DCE9FB), deeper below (#9DBDF0), gently uneven.
    '  vec3 top=vec3(.863,.914,.984),low=vec3(.616,.741,.941);',
    '  vec3 col=mix(low,top,smoothstep(.25,1.,uv.y+(q.x-.5)*.3));',
    // The clouds: their edges eaten into tufts by billows that move with the wind; cream-white,
    // lightly lit gold and peach where they're thick, and a little translucent. A faint lilac haze around them keeps blue and
    // white from meeting flatly.
    '  vec3 white=vec3(1.,.98,.95),gold=vec3(1.,.82,.42),peach=vec3(1.,.68,.52),lilac=vec3(.86,.84,.97);',
    '  float D=clouds(p+(w-.5)*.22,T,ar);',
    '  float b=soft(p*3.4-vec2(T*.04,0.)+w*1.5);',
    '  float cl=smoothstep(.28,.8,D*(.45+1.1*b));',
    '  vec3 cc=mix(white,gold,smoothstep(.4,.8,w.y)*smoothstep(.55,.97,D)*.5);',
    '  cc=mix(cc,peach,smoothstep(.58,.85,q.y)*smoothstep(.65,.98,D)*.3);',
    '  col=mix(col,lilac,smoothstep(.06,.3,D)*.3);',
    '  col=mix(col,cc,cl*.8);',   // a little sky shows through every cloud
    // Paint: wide bands on a diagonal and a gentle unevenness, so the flat fields breathe.
    '  vec2 d=mat2(.8,-.6,.6,.8)*p;',
    '  col*=1.+(soft(p*3.+w*2.)-.5)*.04;',
    '  col*=1.+(soft(d*vec2(1.2,6.)+w*2.)-.5)*.04;',
    '  gl_FragColor=vec4(col,1.);',
    '}'
  ].join('\n');

  // Enlarge the tiny painting through a 5 × 5 Gaussian, then add the grain.
  var SHOW = [
    'precision mediump float;',
    'uniform sampler2D S;uniform vec2 R,P;',   // P: one texel of the painting
    HASH,
    'void main(){',
    '  vec2 uv=gl_FragCoord.xy/R;vec3 c=vec3(0.);float s=0.;',
    '  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){',
    '    vec2 o=vec2(float(i),float(j));float g=exp(-dot(o,o)*.22);',
    '    c+=g*texture2D(S,uv+o*P*.9).rgb;s+=g;}',
    '  c=c/s+(h(gl_FragCoord.xy)-.5)*.035;',   // grain: still, so it never shimmers
    '  gl_FragColor=vec4(c,1.);',
    '}'
  ].join('\n');

  function program(gl, frag) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]].forEach(function (x) {
      var s = gl.createShader(x[0]);
      gl.shaderSource(s, x[1]);
      gl.compileShader(s);
      gl.attachShader(p, s);
    });
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }

  function start(canvas) {
    if (canvas.dataset.sky) return;
    canvas.dataset.sky = '1';
    var gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
    if (!gl) return;
    var paint = program(gl, PAINT), show = program(gl, SHOW);
    if (!paint || !show) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);   // one triangle covers the frame
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    var tex = gl.createTexture(), fb = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var u = {
      pR: gl.getUniformLocation(paint, 'R'), pT: gl.getUniformLocation(paint, 'T'), pM: gl.getUniformLocation(paint, 'M'),
      sR: gl.getUniformLocation(show, 'R'), sP: gl.getUniformLocation(show, 'P'), sS: gl.getUniformLocation(show, 'S')
    };

    var still = matchMedia('(prefers-reduced-motion: reduce), (hover: none) and (pointer: coarse)');   // reduced motion and touch screens: one still sky
    var PACE = 1;   // the sky's clock against real time: lower is slower (0.4 felt like slow motion)
    var seen = false, raf = 0, last = 0;
    var clock = parseFloat(canvas.dataset.start);   // seconds of sky time: data-start picks the opening moment,
    if (!(clock >= 0)) clock = Math.random() * 2000;   // without it each visit opens somewhere new
    var tw = 0, th = 0;   // the painting's size

    function size() {
      var r = canvas.getBoundingClientRect();
      if (!r.width) return;
      var k = Math.min(window.devicePixelRatio || 1, 2) * 0.5;   // the grain at half resolution is fine enough
      var w = Math.min(Math.round(r.width * k), 960);
      canvas.width = w;
      canvas.height = Math.round(w * r.height / r.width);
      tw = 144;   // a texel is about 10px across the frame: soft enough, but the puffs survive
      th = Math.max(8, Math.round(tw * r.height / r.width));
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    function draw() {
      if (!tw) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);   // paint, small
      gl.viewport(0, 0, tw, th);
      gl.useProgram(paint);
      gl.uniform2f(u.pR, tw, th);
      gl.uniform1f(u.pT, clock);
      gl.uniform1f(u.pM, canvas.dataset.motion === 'mix' ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);   // show, large and blurred
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(show);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(u.sS, 0);
      gl.uniform2f(u.sR, canvas.width, canvas.height);
      gl.uniform2f(u.sP, 1 / tw, 1 / th);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      canvas.classList.add('is-drawn');
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      if (now - last < 33) return;   // 30 frames a second is plenty for something this slow
      clock += (now - (last || now)) / 1000 * PACE;
      last = now;
      draw();
    }
    // Held while the page scrolls (it drifts too slowly for the pause to show), so the scroll
    // has the GPU to itself; it carries on a moment after.
    var scrolling = false, scrollT = 0;
    addEventListener('scroll', function () {
      if (!scrolling) { scrolling = true; update(); }
      clearTimeout(scrollT);
      scrollT = setTimeout(function () { scrolling = false; update(); }, 150);
    }, { passive: true, capture: true });   // capture: a strip scrolling sideways (the homepage reel) holds it too
    function update() {
      var run = seen && !scrolling && !document.hidden && !still.matches;
      if (run && !raf) { last = 0; raf = requestAnimationFrame(frame); }
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    size();
    draw();
    // Plays only while it's the piece in view (stage.js: one motion at a time), or failing that while on screen.
    if (window.csStage) window.csStage(canvas.closest('.cs-hero') || canvas, function (on) { seen = on; update(); });
    else new IntersectionObserver(function (e) { seen = e[0].isIntersecting; update(); }).observe(canvas);
    new ResizeObserver(function () { size(); draw(); }).observe(canvas);
    document.addEventListener('visibilitychange', update);
    still.addEventListener('change', update);
    canvas.addEventListener('webglcontextlost', function () { cancelAnimationFrame(raf); raf = 0; canvas.classList.remove('is-drawn'); });
  }

  function init() { document.querySelectorAll('canvas.cs-sky').forEach(start); }
  init();
  document.addEventListener('cs-revealed', init);
})();
