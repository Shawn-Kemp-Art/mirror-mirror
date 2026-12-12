
document.body.innerHTML = '<style>div{color: grey;text-align:center;position:absolute;margin:auto;top:0;right:0;bottom:0;left:0;width:500px;height:100px;}</style><body><div id="loading"><p>This could take a while, please give it at least 5 minutes to render.</p><br><h1 class="spin">⏳</h1><br><h3>Press <strong>?</strong> for shortcut keys</h3><br><p><small>Output contains an embedded blueprint for creating an IRL wall sculpture</small></p></div></body>';

paper.install(window);
window.onload = function() {

document.body.innerHTML = '<style>body {margin: 0px;text-align: center;}</style><canvas resize="true" style="display:block;width:100%;" id="myCanvas"></canvas>';

setquery("fxhash",$fx.hash);
var initialTime = new Date().getTime();

//file name 
var fileName = $fx.hash;

var canvas = document.getElementById("myCanvas");

paper.setup('myCanvas');
paper.activate();

//vvvvvvvvvvvvvvv CLIPPER BOOLEAN ENGINE vvvvvvvvvvvvvvv
var CLIP_SCALE = 100;   // Integer precision for Clipper (100 = 0.01 unit resolution)
var CLIP_FLATTEN = 0.1; // Bezier-to-polygon tolerance (lower = smoother, more points)

function _toClipperPaths(paperItem) {
    var clone = paperItem.clone({ insert: false });
    clone.flatten(CLIP_FLATTEN);
    var children = (clone.className === 'CompoundPath') ? clone.children : [clone];
    var result = [];
    for (var i = 0; i < children.length; i++) {
        var segs = children[i].segments;
        if (segs.length < 3) continue;
        var pts = new Array(segs.length);
        for (var j = 0; j < segs.length; j++) {
            pts[j] = { X: Math.round(segs[j].point.x * CLIP_SCALE),
                       Y: Math.round(segs[j].point.y * CLIP_SCALE) };
        }
        result.push(pts);
    }
    clone.remove();
    return result;
}

function _fromClipperPaths(clipperPaths) {
    if (!clipperPaths || clipperPaths.length === 0) return new Path();
    var compound = new CompoundPath({});
    for (var i = 0; i < clipperPaths.length; i++) {
        var pts = clipperPaths[i];
        if (pts.length < 3) continue;
        var paperPts = new Array(pts.length);
        for (var j = 0; j < pts.length; j++) {
            paperPts[j] = new Point(pts[j].X / CLIP_SCALE, pts[j].Y / CLIP_SCALE);
        }
        compound.addChild(new Path({ segments: paperPts, closed: true, insert: false }));
    }
    // Use non-zero winding — matches Paper.js canvas default and Clipper's output orientation.
    // CleanPolygons removes near-degenerate edges that can cause winding flips at fine tolerances.
    ClipperLib.Clipper.CleanPolygons(clipperPaths, 0.5);
    compound.reorient(true, true);
    return compound;
}

function _clipBool(a, b, clipType) {
    var savedStyle = a.style;
    var clipper = new ClipperLib.Clipper();
    clipper.AddPaths(_toClipperPaths(a), ClipperLib.PolyType.ptSubject, true);
    clipper.AddPaths(_toClipperPaths(b), ClipperLib.PolyType.ptClip, true);
    var solution = new ClipperLib.Paths();
    clipper.Execute(clipType, solution,
        ClipperLib.PolyFillType.pftNonZero,
        ClipperLib.PolyFillType.pftNonZero);
    var result = _fromClipperPaths(solution);
    result.style = savedStyle;
    return result;
}

function clipUnite(a, b)     { return _clipBool(a, b, ClipperLib.ClipType.ctUnion); }
function clipSubtract(a, b)  { return _clipBool(a, b, ClipperLib.ClipType.ctDifference); }
function clipIntersect(a, b) { return _clipBool(a, b, ClipperLib.ClipType.ctIntersection); }
//^^^^^^^^^^^^^ END CLIPPER BOOLEAN ENGINE ^^^^^^^^^^^^^

console.log('hash: '+$fx.hash)
console.log('#'+$fx.iteration)

canvas.style.background = "white";

//Set a seed value for Perlin
var seed = Math.floor($fx.rand()*10000000000000000);

//initialize perlin noise 
var noise = new perlinNoise3d();
noise.noiseSeed(seed);

//read in query strings
var qcolor1 = "AllColors";
if(new URLSearchParams(window.location.search).get('c1')){qcolor1 = new URLSearchParams(window.location.search).get('c1')}; //colors1
var qcolor2 = "None";
if(new URLSearchParams(window.location.search).get('c2')){qcolor2 = new URLSearchParams(window.location.search).get('c2')}; //colors2
var qcolor3 = "None";
if(new URLSearchParams(window.location.search).get('c3')){qcolor3 = new URLSearchParams(window.location.search).get('c3')}; //colors3
var qcolors = R.random_int(1,6);
if(new URLSearchParams(window.location.search).get('c')){qcolors = new URLSearchParams(window.location.search).get('c')}; //number of colors
var qsize = "2";
if(new URLSearchParams(window.location.search).get('s')){qsize = new URLSearchParams(window.location.search).get('s')}; //size
var qcomplexity = R.random_int(1,10);
if(new URLSearchParams(window.location.search).get('d')){qcomplexity = parseInt(new URLSearchParams(window.location.search).get('d'), 10)}; //size
qcomplexity = qcomplexity+3;

var qaspect = "4:5";
if(new URLSearchParams(window.location.search).get('aspect')){qaspect = new URLSearchParams(window.location.search).get('aspect')}; //aspect ratio

//Spanning/merged cells — experimental, opt-in via ?span=1..10 (intensity)
var qspan = new URLSearchParams(window.location.search).get('span');
var spanOn = (qspan != null);
var spanLevel = 4; //1-10: how aggressively cells merge into larger blocks (1 = none)
if (spanOn){ var sv = parseInt(qspan, 10); if (sv >= 1 && sv <= 10){ spanLevel = sv; } }
var spanDensity = (spanLevel-1)/9; //fraction of free cells that try to start a block

var qorientation =R.random_int(1,2) < 2 ? "portrait" : "landscape";
var qframecolor = R.random_int(0,3) < 1 ? "White" : R.random_int(1,3) < 2 ? "Mocha" : "Random";
var qmatwidth = R.random_int(50,100);

//Mirror Mirror series controls
var SHAPES = ["Triangle","Square","Oval","Blob","Hexagon","Pentagon","Star","Starburst","Superellipse","Arc","Semicircle","Crescent","Lens","Teardrop","Heart","Gear"];
var qshape = R.random_choice(["Random"].concat(SHAPES));
var qtwist = R.random_int(3,14); //max degrees of rotation applied per layer
var qconverge = R.random_int(0,80); //how far the nested rings drift off-centre
var qfield = (function(){ var f=R.random_int(1,4); return f==1?"Vortex":f==2?"Curl":"Perlin"; })(); //~1/4 vortex, 1/4 curl
var qbanding = R.random_int(0,60); //uneven ring widths
var qwhirl = R.random_int(0,70); //twist acceleration toward the centre


//fxparams
definitions = [
    {
        id: "layers",
        name: "Layers",
        type: "number",
        default: 12,
        options: {
            min: 6,
            max: 24,
            step: 1,
        },  
    },
    {
        id: "orientation",
        name: "Orientation",
        type: "select",
        default: qorientation,
        options: {options: ["portrait", "landscape"]},
    },
    {
        id: "aspectratio",
        name: "Aspect ratio",
        type: "select",
        default: qaspect,
        options: {options: ["1:1", "2:5","3:5","4:5","54:86","296:420"]},
    },
    {
        id: "size",
        name: "Size",
        type: "select",
        default: qsize,
        options: {options: ["1", "2", "3"]},
    },
    {
        id: "colors",
        name: "Max # of colors",
        type: "number",
        default: qcolors,
        options: {
            min: 1,
            max: 6,
            step: 1,
        },  
    },
    {
        id: "colors1",
        name: "Pallete 1",
        type: "select",
        default: qcolor1,
        options: {options: palleteNames},
    },
    {
        id: "colors2",
        name: "Pallete 2",
        type: "select",
        default: qcolor2,
        options: {options: palleteNames},
    },
    {
        id: "colors3",
        name: "Pallete 3",
        type: "select",
        default: qcolor3,
        options: {options: palleteNames},
    },
    {
        id: "framecolor",
        name: "Frame color",
        type: "select",
        default: qframecolor,
        options: {options: ["Random","White","Mocha"]},
    },
    {
        id: "shape",
        name: "Shape",
        type: "select",
        default: qshape,
        options: {options: ["Random"].concat(SHAPES)},
    },
    {
        id: "twist",
        name: "Twist",
        type: "number",
        default: qtwist,
        options: {
            min: 0,
            max: 24,
            step: 1,
        },
    },
    {
        id: "converge",
        name: "Converge",
        type: "number",
        default: qconverge,
        options: {
            min: 0,
            max: 100,
            step: 5,
        },
    },
    {
        id: "field",
        name: "Field",
        type: "select",
        default: qfield,
        options: {options: ["Perlin","Vortex","Curl"]},
    },
    {
        id: "banding",
        name: "Banding",
        type: "number",
        default: qbanding,
        options: {
            min: 0,
            max: 100,
            step: 5,
        },
    },
    {
        id: "whirl",
        name: "Whirl",
        type: "number",
        default: qwhirl,
        options: {
            min: 0,
            max: 100,
            step: 5,
        },
    },
    {
        id: "gridsize",
        name: "Grids",
        type: "number",
        default: qcomplexity,
        options: {
            min: 3,
            max: 13,
            step: 1,
        },  
    },
    {
        id: "matwidth",
        name: "Mat size",
        type: "number",
        default: qmatwidth,
        options: {
            min: 50,
            max: 150,
            step: 10,
        },  
    },
   
    ]


$fx.params(definitions)
var scale = $fx.getParam('size');
var stacks = $fx.getParam('layers');
var numofcolors = $fx.getParam('colors');

//Mirror Mirror: resolve the shape for this edition
var shapeType = $fx.getParam('shape');
if (shapeType == "Random"){shapeType = R.random_choice(SHAPES);}
var twist = $fx.getParam('twist');
var converge = $fx.getParam('converge')/100;
var fieldMode = $fx.getParam('field');
var vortexSign = R.random_bool(0.5) ? 1 : -1; //which way the global swirl turns
var banding = $fx.getParam('banding')/100;
var whirl = $fx.getParam('whirl')/100;
var whirlExp = 1 + whirl*2; //1 = linear twist, up to 3 = tight whirlpool core

// Perlin cumulative ring-width profile: ringFrac[k] is the normalised inset of
// ring k (0 outer -> 1 inner). Even spacing would be k/K; here the per-ring
// widths come from noise, so bands are unevenly spaced. Shared by every cell.
var ringFrac = [0];
(function(){
    var K = stacks-2;
    if (K < 1){ ringFrac[1] = 1; return; }
    var widths = [], total = 0;
    for (var k=0; k<K; k++){ var w = 0.35 + noise.get(k*0.4, 555); widths.push(w); total += w; }
    var acc = 0;
    for (var k=0; k<K; k++){ acc += widths[k]; ringFrac[k+1] = acc/total; }
})();


//Set the properties for the artwork where 100 = 1 inch
var wide = 800; 
var high = 1000; 

if ($fx.getParam('aspectratio')== "1:1"){wide = 800; high = 800};
if ($fx.getParam('aspectratio')== "2:5"){wide = 400; high = 1000};
if ($fx.getParam('aspectratio')== "3:5"){wide = 600; high = 1000};
if ($fx.getParam('aspectratio')== "4:5"){wide = 800; high = 1000};
if ($fx.getParam('aspectratio')== "54:86"){wide = 540; high = 860};
if ($fx.getParam('aspectratio')== "296:420"){wide =705; high = 1000};


var ratio = 1/scale;//use 1/4 for 32x40 - 1/3 for 24x30 - 1/2 for 16x20 - 1/1 for 8x10
var minOffset = ~~(7*ratio); //this is aproximatly .125"
var framewidth = ~~($fx.getParam('matwidth')*ratio*scale); 
var framradius = 0;


// Set a canvas size for when layers are exploded where 100=1in
var panelWide = 1600; 
var panelHigh = 2000; 
 
paper.view.viewSize.width = 2400;
paper.view.viewSize.height = 2400;


var colors = []; var palette = []; 

// set a pallete based on color schemes
var newPalette = [];
newPalette = this[$fx.getParam('colors1')].concat(this[$fx.getParam('colors2')],this[$fx.getParam('colors3')]);
// pal: the exact paper colors to draw from, as "Name:HEX" pairs separated by commas
// (the studio sends the colors in stock for the chosen tones). It replaces the named
// palettes above; without it the generator works as before.
var qpal = parseColorList(new URLSearchParams(window.location.search).get('pal'));
if (qpal.length) newPalette = qpal;
function parseColorList(s){
    if (!s) return [];
    return s.split(',').map(function(entry){
        var i = entry.lastIndexOf(':');
        var name = (i >= 0 ? entry.slice(0, i) : '').trim();
        var hex = (i >= 0 ? entry.slice(i+1) : entry).trim().replace(/^#/, '').toUpperCase();
        if (!/^[0-9A-F]{6}$/.test(hex)) return null;
        return {"Hex": "#"+hex, "Name": name || "#"+hex};
    }).filter(function(c){ return c; });
}
for (c=0; c<numofcolors; c=c+1){palette[c] = newPalette[R.random_int(0, newPalette.length-1)]}  
console.log(newPalette);

//randomly assign colors to layers
for (c=0; c<stacks; c=c+1){colors[c] = palette[R.random_int(0, palette.length-1)];};

//or alternate colors
p=0;for (var c=0; c<stacks; c=c+1){colors[c] = palette[p];p=p+1;if(p==palette.length){p=0};}

console.log(colors);

if ($fx.getParam('framecolor')=="White"){colors[stacks-1]={"Hex":"#FFFFFF", "Name":"Smooth White"}};
if ($fx.getParam('framecolor')=="Mocha"){colors[stacks-1]={"Hex":"#4C4638", "Name":"Mocha"}};
// fc: the color of the top (frame) layer, as "Name:HEX". Overrides the frame color above.
var qfc = parseColorList(new URLSearchParams(window.location.search).get('fc'));
if (qfc.length) colors[stacks-1] = qfc[0];


var woodframe = new Path();var framegap = new Path();
var fColor = frameColors[R.random_int(0, frameColors.length-1)];
fColor = {"Hex":"#60513D","Name":"Walnut"};
var frameColor = fColor.Hex;

//adjust the canvas dimensions
w=wide;h=high;
var orientation="Portrait";
 
if ($fx.getParam('orientation')=="landscape"){wide = h;high = w;orientation="Landscape";};
if ($fx.getParam('orientation')=="portrait"){wide = w;high = h;orientation="Portrait";};

//setup the project variables


//Set the line color
linecolor={"Hex":"#4C4638", "Name":"Mocha"};


//************* Draw the layers ************* 


sheet = []; //This will hold each layer

var px=0;var py=0;var pz=0;var prange=.1; 


//define a grid
        var drawareawide = wide-framewidth*2;
        var drawareahigh = high-framewidth*2;
        var gridsize = ~~(drawareawide/R.random_int(4, 8));
        var gridsize = ~~(drawareawide/$fx.getParam('gridsize'));
        var gridoffsetX = ~~(drawareawide % gridsize/2)
        var gridoffsetY = ~~(drawareahigh % gridsize/2)
        var gridmargins = minOffset*R.random_int(2, 5);


        var grid=[];

        // Vortex field reference: the centre of the drawing area and the longest
        // distance to it, so distance can be normalised to 0..1 across the grid.
        var vortexCX = wide/2, vortexCY = high/2;
        var vortexMax = Math.sqrt(Math.pow(wide/2-framewidth,2) + Math.pow(high/2-framewidth,2));
        var quadrantShape = (shapeType=="Triangle"||shapeType=="Square"||shapeType=="Arc"||shapeType=="Semicircle");

        // Per-cell fields (twist/orientation/convergence...). gx,gy = cell origin;
        // ccx,ccy = cell centre; cgsize = the square base used for nesting maths.
        // Noise is always sampled by the base grid unit so neighbours stay aligned.
        function cellFields(gx, gy, ccx, ccy, cgsize){
            var rotStep, baseRot;
            if (fieldMode == "Vortex"){
                var vdx = ccx - vortexCX, vdy = ccy - vortexCY;
                var vdist = Math.sqrt(vdx*vdx + vdy*vdy);
                var orient = Math.atan2(vdy, vdx)*180/Math.PI + 90; // tangent to circles
                baseRot = quadrantShape ? ~~((((orient%360)+360)%360)/90)*90 : orient;
                rotStep = vortexSign * twist * (0.25 + 0.75*vdist/vortexMax);
            } else if (fieldMode == "Curl"){
                // Orientation follows the curl of a low-frequency potential field,
                // (dphi/dy, -dphi/dx) -> a divergence-free flow, so cells line up
                // into smooth streams and eddies across the grid.
                var cf = 0.35, eps = 0.75;
                var nx = gx/gridsize*cf, ny = gy/gridsize*cf;
                var dphidy = noise.get(nx, ny+eps, 123) - noise.get(nx, ny-eps, 123);
                var dphidx = noise.get(nx+eps, ny, 123) - noise.get(nx-eps, ny, 123);
                var corient = Math.atan2(dphidy, -dphidx)*180/Math.PI;
                baseRot = quadrantShape ? ~~((((corient%360)+360)%360)/90)*90 : corient;
                // twist drifts coherently too (low-frequency signed field), giving
                // regions that spiral the same way -> eddies along the current
                rotStep = (noise.get(gx/gridsize*0.4, gy/gridsize*0.4, 321)-0.5)*2*twist;
            } else {
                rotStep = (noise.get(gx*prange, gy*prange, 77)-0.5)*2*twist;
                var orientNoise = noise.get(gx/gridsize*0.6, gy/gridsize*0.6, 50);
                baseRot = quadrantShape ? ~~(orientNoise*4)*90 : orientNoise*360;
            }
            return {
                rotStep: rotStep,
                baseRot: baseRot,
                dev:    noise.get(gx/gridsize*0.6, gy/gridsize*0.6, 88),
                sexp:   noise.get(gx/gridsize*0.6, gy/gridsize*0.6, 66),
                focusX: (noise.get(gx/gridsize*0.6, gy/gridsize*0.6, 33)-0.5)*0.9*converge,
                focusY: (noise.get(gx/gridsize*0.6, gy/gridsize*0.6, 44)-0.5)*0.9*converge
            };
        }

        // Enumerate column / row origins, then walk them as a cell matrix. With
        // ?span on, some free cells grow into 2x2 / 3x3 / 1xN blocks (a single
        // large shape spanning several cells), breaking the uniform metronome.
        var colX = [], rowY = [];
        for (xi = framewidth+gridoffsetX; xi < wide-framewidth-gridoffsetX; xi += gridsize){ colX.push(xi); }
        for (yi = framewidth+gridoffsetY; yi < high-framewidth-gridoffsetY-1; yi += gridsize){ rowY.push(yi); }
        var cols = colX.length, rows = rowY.length;

        var occ = [];
        for (var r=0; r<rows; r++){ occ.push(new Array(cols).fill(false)); }

        for (var r=0; r<rows; r++){
            for (var c=0; c<cols; c++){
                if (occ[r][c]) continue;

                var bw=1, bh=1; // block size in cells
                if (spanOn && R.random_bool(spanDensity)){
                    var choice = R.random_int(0,3);
                    if      (choice==0){ bw=2; bh=2; }
                    else if (choice==1){ bw=R.random_int(2,4); bh=1; } // horizontal strip
                    else if (choice==2){ bw=1; bh=R.random_int(2,4); } // vertical strip
                    else               { bw=3; bh=3; }                 // big anchor
                    if (c+bw>cols){ bw = cols-c; }
                    if (r+bh>rows){ bh = rows-r; }
                    var fits=true;
                    for (var rr=r; rr<r+bh && fits; rr++){
                        for (var cc=c; cc<c+bw && fits; cc++){ if (occ[rr][cc]) fits=false; }
                    }
                    if (!fits){ bw=1; bh=1; }
                }
                for (var rr=r; rr<r+bh; rr++){
                    for (var cc=c; cc<c+bw; cc++){ occ[rr][cc]=true; }
                }

                x = colX[c]; y = rowY[r];
                var gw = bw*gridsize, gh = bh*gridsize;
                gsize = Math.min(gw, gh); // square base for nesting; stretched to fill
                var ccx = x + gw/2, ccy = y + gh/2;
                var f = cellFields(x, y, ccx, ccy, gsize);
                grid.push({x, y, gw, gh, gsize,
                           rotStep: f.rotStep, baseRot: f.baseRot, dev: f.dev,
                           sexp: f.sexp, focusX: f.focusX, focusY: f.focusY});
            }
        }



var features = {};
var renderTime;

paper.view.autoUpdate = false;

(async () => {

// Clipper cold-start fix: the very first boolean op returns empty if it runs
// before paper.js has yielded/rendered once, which would drop layer 0. Yield
// once here so the first real op (drawFrame for z=0) isn't the cold one.
paper.view.update();
await new Promise(resolve => setTimeout(resolve, 0));

//---- Draw the Layers


for (z = 0; z < stacks; z++) {
    pz=z*prange;
    
    drawFrame(z); // Draw the initial frame
    solid(z);
    //if(z==0){solid(z)}

         //-----Draw each layer
        if(z<stacks-1 && z!=0 ){
            if (z==stacks-2){oset = minOffset}else{oset = ~~(minOffset*(stacks-z-1))}
            var li = R.random_int(12, 12);
            for (l=0;l<li;l++){
                //somelines(z); 
            }
            

        }


        
for (i=0;i<grid.length;i++){
            var g = grid[i];
            var cx = g.x + g.gw/2;
            var cy = g.y + g.gh/2;
            var center = new Point(cx, cy);

            // merged blocks are rectangular: build geometry on a square base
            // (g.gsize) centred on the cell, then scale it UNIFORMLY by the larger
            // dimension so the shape keeps its aspect and is simply cropped by the
            // cell rectangle (rather than stretched to the cell's proportions)
            var sx = g.gw/g.gsize, sy = g.gh/g.gsize;
            var fill = Math.max(sx, sy);
            var scaled = (fill != 1);

            // the cell opening, inset to leave the dark grid dividers
            var cell = new Path.Rectangle(new Point(cx-(g.gw-gridmargins)/2, cy-(g.gh-gridmargins)/2),
                                          new Size(g.gw-gridmargins, g.gh-gridmargins));

            // The frame layer (top) is cut into the grid openings. Everything
            // below shows through them; the nested shape cuts run on layer 2 and
            // down, so the area around each shape reads as layer 2.
            if (z == stacks-1){
                cut(z, cell);
                continue;
            }

            // ring index: 0 = outer (largest) ring, stacks-2 = innermost
            var rotLayer = (stacks-2-z);
            var rl = (stacks-2 > 0) ? rotLayer/(stacks-2) : 0; // 0 outer -> 1 inner

            // Non-uniform ring widths: blend even telescoping (rl) with the
            // perlin cumulative profile so the bands are unevenly spaced.
            var frac = (1-banding)*rl + banding*ringFrac[rotLayer];
            var maxInset = (stacks-2)*(g.gsize/(stacks*2));
            var zshrink = ~~(frac*maxInset);
            var size = g.gsize - gridmargins*2 - zshrink*2;
            if (size <= 2){ cell.remove(); continue; }

            // Accelerating twist: rotation grows nonlinearly toward the centre
            // (whirlExp>1) so the spiral core tightens into a whirlpool; at
            // whirlExp==1 this is the original even-per-layer twist.
            var twistAmt = g.rotStep * (stacks-2) * Math.pow(rl, whirlExp);
            var angle = g.baseRot + twistAmt;

            // convergence: rings drift from the cell centre (outer) toward the
            // per-cell focus point (inner) as they shrink
            var shapeCenter = new Point(cx + g.focusX*g.gsize*rl, cy + g.focusY*g.gsize*rl);

            if (shapeType == "Triangle"){
                // Split the cell on the diagonal (fixed by baseRot). Only the
                // triangle half gets nested cuts; the other half is left solid,
                // so it shows the flat layer-2 color.
                var baseTri = makeShape("Triangle", center, g.gsize-gridmargins, g);
                baseTri.rotate(g.baseRot, center);
                if (scaled) baseTri.scale(fill, center);
                var activeHalf = clipIntersect(baseTri, cell);
                baseTri.remove();

                // no gridmargins inset here: the largest ring fills the whole
                // half edge-to-edge, so there's no layer-2 border around it
                var triSize = g.gsize - zshrink*2;
                var tri = makeShape("Triangle", shapeCenter, triSize, g);
                tri.rotate(angle, shapeCenter);
                if (scaled) tri.scale(fill, center);
                var triClip = clipIntersect(tri, activeHalf);
                tri.remove();
                cut(z, triClip);

                activeHalf.remove();
                cell.remove();

            } else if (shapeType == "Arc"){
                // quarter-disc fan anchored at a cell corner (chosen by baseRot);
                // the wedge spins with the twist, so inner arcs spiral outward
                var quad = (~~(g.baseRot/90)) % 4;
                var half = (g.gsize-gridmargins)/2;
                var x0=cx-half, y0=cy-half, x1=cx+half, y1=cy+half;
                var apex, dir;
                if      (quad==0){ apex=new Point(x0,y0); dir=45;  }
                else if (quad==1){ apex=new Point(x1,y0); dir=135; }
                else if (quad==2){ apex=new Point(x1,y1); dir=225; }
                else             { apex=new Point(x0,y1); dir=315; }

                var radius = g.gsize - gridmargins - zshrink*2;
                var start = dir - 45 + twistAmt; // 90-degree sweep
                var sector = sectorPath(apex, radius, start, start+90);
                if (scaled) sector.scale(fill, center);
                var arcClip = clipIntersect(sector, cell);
                sector.remove(); cell.remove();
                cut(z, arcClip);

            } else if (shapeType == "Semicircle"){
                // half-disc sitting on a cell edge (edge chosen by baseRot); the
                // rest of the cell stays flat layer-2, like the split triangle.
                // Nested half-discs anchored at the edge midpoint form a rainbow.
                var quad = (~~(g.baseRot/90)) % 4;
                var half = (g.gsize-gridmargins)/2;
                var x0=cx-half, y0=cy-half, x1=cx+half, y1=cy+half;
                var apex, dir;
                if      (quad==0){ apex=new Point(cx, y1); dir=270; } // bottom edge, bulge up
                else if (quad==1){ apex=new Point(x0, cy); dir=0;   } // left edge, bulge right
                else if (quad==2){ apex=new Point(cx, y0); dir=90;  } // top edge, bulge down
                else             { apex=new Point(x1, cy); dir=180; } // right edge, bulge left

                var radius = (g.gsize - gridmargins)/2 - zshrink;
                if (radius <= 2){ cell.remove(); continue; }
                var start = dir - 90 + twistAmt; // 180-degree sweep
                var sector = sectorPath(apex, radius, start, start+180);
                if (scaled) sector.scale(fill, center);
                var semiClip = clipIntersect(sector, cell);
                sector.remove(); cell.remove();
                cut(z, semiClip);

            } else {
                // build this layer's shape, twist it, stretch to fill, then clip
                // to the cell so it never bleeds into the dividers
                var shape = makeShape(shapeType, shapeCenter, size, g);
                shape.rotate(angle, shapeCenter);
                if (scaled) shape.scale(fill, center);
                var clipped = clipIntersect(shape, cell);
                shape.remove(); cell.remove();
                cut(z, clipped);
            }
}

    frameIt(z);// finish the layer with a final frame cleanup 

    cutMarks(z);
    hanger(z);// add hanger holes
    if (z == stacks-1) {signature(z);}// sign the top layer
    sheet[z].scale(2.2);
    sheet[z].position = new Point(paper.view.viewSize.width/2, paper.view.viewSize.height/2);
   
    var group = new Group(sheet[z]);
    
    console.log(z)//Show layer completed in console

    paper.view.update();
    await new Promise(resolve => setTimeout(resolve, 0));

}//end z loop

//--------- Finish up the preview ----------------------- 

    // Build the features and trigger an fxhash preview
    features = {};
    features.Size =  ~~(wide/100/ratio)+" x "+~~(high/100/ratio)+" inches";
    features.Width = ~~(wide/100/ratio);
    features.Height = ~~(high/100/ratio);
    features.Depth = stacks*0.0625;
    features.Layers = stacks;
    features.Shape = shapeType;
    features.Twist = twist;
    features.Converge = $fx.getParam('converge');
    features.Field = fieldMode;
    features.Banding = $fx.getParam('banding');
    features.Whirl = $fx.getParam('whirl');
    features.Span = spanOn ? spanLevel : "off";
    for (l=stacks;l>0;l--){
    var key = "layer: "+(stacks-l+1)
    features[key] = colors[l-1].Name
    }
    console.log(features);
    $fx.features(features);
    //$fx.preview();

//Begin send to studio.shawnkemp.art **************************************************************
     studioAPI.setApiBase('https://studio-shawnkemp-art.vercel.app');
     if(new URLSearchParams(window.location.search).get('skart')){sendAllExports()};
//End send to studio.shawnkemp.art **************************************************************

      var finalTime = new Date().getTime();
    renderTime = (finalTime - initialTime)/1000
    console.log ('Render took : ' +  renderTime.toFixed(2) + ' seconds' );

    paper.view.autoUpdate = true;
    paper.view.update();

})();

async function sendAllExports() {

        paper.view.update();
        // Send canvas as PNG
        await studioAPI.sendCanvas(myCanvas, $fx.hash, $fx.hash+".png");

        // Send SVG
        await studioAPI.sendSVG(project.exportSVG({asString: true}), $fx.hash, $fx.hash+".svg");

        // send colors
        var content = JSON.stringify(features,null,2);

        // Send text/JSON
        await studioAPI.sendText(JSON.stringify(colors), $fx.hash, "Colors-"+$fx.hash+".json");

        // 2. Add frame
        floatingframe();
        paper.view.update();
        // 3. Framed PNGs (Black, White, Walnut, Maple)
        var frameOptions = [
            { name: "Black", hex: "#1f1f1f" },
            { name: "White", hex: "#f9f9f9" },
            { name: "Walnut", hex: "#60513D" },
            { name: "Maple", hex: "#ebd9c0" }
        ];
        for (var i = 0; i < frameOptions.length; i++) {
            woodframe.style = { fillColor: frameOptions[i].hex };
            var fileName = "Framed" + frameOptions[i].name + "-" + $fx.hash;
            paper.view.update();

            await studioAPI.sendCanvas(myCanvas,  $fx.hash, fileName+".png");
        }
        // 4. Remove frame
        floatingframe();
        // 5. Blueprint SVG
        for (var z = 0; z < stacks; z++) {
            sheet[z].style = {
                fillColor: null,
                strokeWidth: 0.1,
                strokeColor: lightburn[stacks - z - 1].Hex,
                shadowColor: null,
                shadowBlur: null,
                shadowOffset: null
            };
            sheet[z].selected = true;
        }
        paper.view.update();

        // Send SVG
        await studioAPI.sendSVG(project.exportSVG({asString: true}), $fx.hash, "Blueprint-" + $fx.hash+".svg");
        // 6. Plotting SVG
        for (var z = 0; z < stacks; z++) {
            sheet[z].style = {
                fillColor: null,
                strokeWidth: 0.1,
                strokeColor: plottingColors[stacks - z - 1].Hex,
                shadowColor: null,
                shadowBlur: null,
                shadowOffset: null
            };
            sheet[z].selected = true;
        }
        for (var z = 0; z < stacks; z++) {
            if (z < stacks - 1) {
                for (var zs = z + 1; zs < stacks; zs++) {
                    var old = sheet[z];
                    sheet[z] = clipSubtract(sheet[z], sheet[zs]);
                    old.remove();
                }
            }
        }
        paper.view.update();
        // Send SVG
        await studioAPI.sendSVG(project.exportSVG({asString: true}), $fx.hash, "Plotting-" + $fx.hash+".svg");

        // Send features
        await studioAPI.sendFeatures($fx.hash, features);

        console.log("All exports sent!");
        studioAPI.signalComplete();
    }


      

//vvvvvvvvvvvvvvv PROJECT FUNCTIONS vvvvvvvvvvvvvvv

// Mirror Mirror: build one shape centered on a cell at a given size.
// `g` carries the cell coords so the Blob stays consistent across layers.
function makeShape(type, center, size, g){
    var cx = center.x, cy = center.y, h = size/2;

    if (type == "Square"){
        return new Path.Rectangle(new Point(cx-h, cy-h), new Size(size, size));
    }

    if (type == "Oval"){
        var w = size*0.82; // slightly portrait, like the example ovals
        return new Path.Ellipse(new Rectangle(cx-w/2, cy-h, w, size));
    }

    if (type == "Triangle"){
        // right triangle inscribed in the cell, shrinks toward its bbox center
        return new Path({segments: [
            new Point(cx-h, cy+h),
            new Point(cx+h, cy+h),
            new Point(cx-h, cy-h)
        ], closed: true});
    }

    if (type == "Hexagon"){
        return new Path.RegularPolygon(center, 6, h);
    }

    if (type == "Pentagon"){
        return new Path.RegularPolygon(center, 5, h);
    }

    if (type == "Star"){
        // chunky 5-point star
        return new Path.Star(center, 5, h, h*0.42);
    }

    if (type == "Starburst"){
        // many thin radiating spikes
        return new Path.Star(center, 12, h, h*0.55);
    }

    if (type == "Superellipse"){
        // morphs from round (n~2) to boxy (large n) via a per-cell exponent;
        // low values (<1) pinch the sides into a concave star
        var n = (g.sexp != null) ? (0.65 + g.sexp*g.sexp*5) : 2;
        var ex = 2/n;
        var pts = [];
        var steps = 56;
        for (var i=0; i<steps; i++){
            var t = i/steps*Math.PI*2;
            var ct = Math.cos(t), st = Math.sin(t);
            var sx = (ct<0?-1:1)*Math.pow(Math.abs(ct), ex);
            var sy = (st<0?-1:1)*Math.pow(Math.abs(st), ex);
            pts.push(new Point(cx + sx*h, cy + sy*h));
        }
        return new Path({segments: pts, closed: true});
    }

    if (type == "Blob"){
        // Irregular rounded shape. Both the silhouette and how far it deviates
        // from a circle are sampled from low-frequency noise keyed to the cell's
        // grid position, so neighbouring blobs morph gradually into one another
        // (and every layer within a cell shares the same silhouette).
        var dev = (g.dev != null) ? (0.15 + g.dev*0.45) : 0.35;
        var fx = g.x/gridsize*0.5, fy = g.y/gridsize*0.5; // smooth cell field
        var pts = [];
        var n = 12;
        for (var a=0; a<n; a++){
            var ang = a/n*Math.PI*2;
            var rn = noise.get(fx + Math.cos(ang)*0.7,
                               fy + Math.sin(ang)*0.7, 7); //0..1
            var r = h*((1-dev) + rn*dev);
            pts.push(new Point(cx + Math.cos(ang)*r, cy + Math.sin(ang)*r));
        }
        var blob = new Path({segments: pts, closed: true});
        blob.smooth();
        return blob;
    }

    if (type == "Crescent"){
        // moon: a disc with an offset disc subtracted out
        var outer = new Path.Circle(center, h);
        var inner = new Path.Circle(new Point(cx + h*0.5, cy), h*0.9);
        var cres = clipSubtract(outer, inner);
        outer.remove(); inner.remove();
        return cres;
    }

    if (type == "Lens"){
        // vesica: two circular arcs meeting at top and bottom cusps
        var w = h*0.58;
        var lens = new Path();
        lens.moveTo(new Point(cx, cy-h));
        lens.arcTo(new Point(cx-w, cy), new Point(cx, cy+h));
        lens.arcTo(new Point(cx+w, cy), new Point(cx, cy-h));
        lens.closePath();
        return lens;
    }

    if (type == "Teardrop"){
        // pointed at the top, round at the bottom
        var drop = new Path();
        drop.moveTo(new Point(cx, cy-h));
        drop.arcTo(new Point(cx-h*0.72, cy+h*0.2), new Point(cx, cy+h));
        drop.arcTo(new Point(cx+h*0.72, cy+h*0.2), new Point(cx, cy-h));
        drop.closePath();
        return drop;
    }

    if (type == "Heart"){
        // classic parametric heart curve, scaled to the cell
        var pts = [];
        var steps = 64;
        for (var i=0; i<steps; i++){
            var t = i/steps*Math.PI*2;
            var hx = 16*Math.pow(Math.sin(t),3);
            var hy = 13*Math.cos(t) - 5*Math.cos(2*t) - 2*Math.cos(3*t) - Math.cos(4*t);
            pts.push(new Point(cx + hx/16*h, cy - hy/16*h));
        }
        return new Path({segments: pts, closed: true});
    }

    if (type == "Gear"){
        // cog with flat-topped square teeth (4 vertices per tooth)
        var teeth = 9;
        var seg = teeth*4;
        var pts = [];
        for (var i=0; i<seg; i++){
            var rad = (i % 4 < 2) ? h : h*0.72;
            var ang = i/seg*Math.PI*2;
            pts.push(new Point(cx + Math.cos(ang)*rad, cy + Math.sin(ang)*rad));
        }
        return new Path({segments: pts, closed: true});
    }

    // fallback
    return new Path.Rectangle(new Point(cx-h, cy-h), new Size(size, size));
}

// Filled circular sector (pie wedge) from an apex point, used by the Arc fan.
// a0deg/a1deg are absolute angles in degrees (0 = +x, clockwise in screen space).
function sectorPath(apex, radius, a0deg, a1deg){
    var a0 = a0deg*Math.PI/180, a1 = a1deg*Math.PI/180;
    var pts = [apex.clone()];
    var steps = 20;
    for (var i=0; i<=steps; i++){
        var a = a0 + (a1-a0)*i/steps;
        pts.push(new Point(apex.x + Math.cos(a)*radius, apex.y + Math.sin(a)*radius));
    }
    return new Path({segments: pts, closed: true});
}

function somelines(z){
        p = []
        y = R.random_int(0, high);
        p[0]=new Point(0,y)
        y2 = R.random_int(0, high);
        p[1]=new Point(wide,y2)
        lines = new Path.Line (p[0],p[1]); 
        mesh = PaperOffset.offsetStroke(lines, minOffset,{ cap: 'butt' });
        mesh.flatten(4);
        mesh.smooth();
        lines.remove();
        join(z,mesh); 
        mesh.remove();

    
}




//^^^^^^^^^^^^^ END PROJECT FUNCTIONS ^^^^^^^^^^^^^ 




//--------- Helper functions ----------------------- 

function floatingframe(){
    var frameWide=~~(34*ratio);var frameReveal = ~~(12*ratio);
  if (framegap.isEmpty()){
        var outsideframe = new Path.Rectangle(new Point(0, 0),new Size(~~(wide+frameReveal*2), ~~(high+frameReveal*2)), framradius)
        var insideframe = new Path.Rectangle(new Point(frameReveal, frameReveal),new Size(wide, high)) 
        framegap = clipSubtract(outsideframe, insideframe);
        outsideframe.remove();insideframe.remove();
        framegap.scale(2.2);
        framegap.position = new Point(paper.view.viewSize.width/2, paper.view.viewSize.height/2);
        framegap.style = {fillColor: '#1A1A1A', strokeColor: "#1A1A1A", strokeWidth: 1*ratio};
    } else {framegap.removeChildren()} 
    
    if (woodframe.isEmpty()){
        var outsideframe = new Path.Rectangle(new Point(0, 0),new Size(wide+frameWide*2+frameReveal*2, high+frameWide*2+frameReveal*2), framradius)
        var insideframe = new Path.Rectangle(new Point(frameWide, frameWide),new Size(wide+frameReveal*2, high+frameReveal*2)) 
        woodframe = clipSubtract(outsideframe, insideframe);
        outsideframe.remove();insideframe.remove();
        woodframe.scale(2.2);
        woodframe.position = new Point(paper.view.viewSize.width/2, paper.view.viewSize.height/2);
        var framegroup = new Group(woodframe);
        woodframe.style = {fillColor: frameColor, strokeColor: "#60513D", strokeWidth: 2*ratio,shadowColor: new Color(0,0,0,[0.5]),shadowBlur: 20,shadowOffset: new Point(10*2.2, 10*2.2)};
    } else {woodframe.removeChildren()} 
    //fileName = "Framed-"+$fx.hash;
}

function rangeInt(range,x,y,z){
    var v = ~~(range-(noise.get(x,y,z)*range*2));
    return (v);
}

// Add shape s to sheet z
function join(z,s){
    var old = sheet[z];
    sheet[z] = clipUnite(s, sheet[z]);
    old.remove();
    s.remove();
}

// Subtract shape s from sheet z
function cut(z,s){
    var old = sheet[z];
    sheet[z] = clipSubtract(sheet[z], s);
    old.remove();
    s.remove();
}

function drawFrame(z){
    var outsideframe = new Path.Rectangle(new Point(0, 0),new Size(wide, high), framradius)
    var insideframe = new Path.Rectangle(new Point(framewidth, framewidth),new Size(wide-framewidth*2, high-framewidth*2)) 
    //var outsideframe = new Path.Circle(new Point(wide/2, wide/2),wide/2);
    //var insideframe = new Path.Circle(new Point(wide/2, wide/2),wide/2-framewidth);


    sheet[z] = clipSubtract(outsideframe, insideframe);
    outsideframe.remove();insideframe.remove();
}


function solid(z){
    outsideframe = new Path.Rectangle(new Point(1,1),new Size(wide-1, high-1), framradius)
    //outsideframe = new Path.Circle(new Point(wide/2),wide/2)
    var old = sheet[z];
    sheet[z] = clipUnite(sheet[z], outsideframe);
    old.remove();
    outsideframe.remove();
}



function frameIt(z){
        //Trim to size
        var outsideframe = new Path.Rectangle(new Point(0, 0),new Size(wide, high), framradius)
        //var outsideframe = new Path.Circle(new Point(wide/2, wide/2),wide/2);
        var old = sheet[z];
        sheet[z] = clipIntersect(outsideframe, sheet[z]);
        old.remove();
        outsideframe.remove();

        //Make sure there is still a solid frame
        var outsideframe = new Path.Rectangle(new Point(0, 0),new Size(wide, high), framradius)
        var insideframe = new Path.Rectangle(new Point(framewidth, framewidth),new Size(wide-framewidth*2, high-framewidth*2))
        //var outsideframe = new Path.Circle(new Point(wide/2, wide/2),wide/2);
        //var insideframe = new Path.Circle(new Point(wide/2, wide/2),wide/2-framewidth);

        var frame = clipSubtract(outsideframe, insideframe);
        outsideframe.remove();insideframe.remove();
        var old = sheet[z];
        sheet[z] = clipUnite(sheet[z], frame);
        old.remove();
        frame.remove();
         
        
        sheet[z].style = {fillColor: colors[z].Hex, strokeColor: linecolor.Hex, strokeWidth: 1*ratio,shadowColor: new Color(0,0,0,[0.3]),shadowBlur: 20,shadowOffset: new Point((stacks-z)*2.3, (stacks-z)*2.3)};
}

function cutMarks(z){
    if (z<stacks-1 && z!=0) {
          for (etch=0;etch<stacks-z;etch++){
                var layerEtch = new Path.Circle(new Point(50+etch*10,25),2)
                cut(z,layerEtch)
            } 
        }
}

function signature(z){
    shawn = new CompoundPath(sig);
    shawn.strokeColor = 'green';
    shawn.fillColor = 'green';
    shawn.strokeWidth = 1;
    shawn.scale(ratio*.9)
    shawn.position = new Point(wide-framewidth-~~(shawn.bounds.width/2), high-framewidth+~~(shawn.bounds.height));
    cut(z,shawn)
}

function hanger (z){
    // Mounting holes, counted from the back layer (z = 0).
    // Sizes are physical diameters in mm and stay the same at every print size.
    var smallHoleMM = 7, smallHoleLayers = 3;  // back layers: small holes
    var largeHoleMM = 12, largeHoleLayers = 1; // next layers: large holes, then none
    if (scale <= 0 || z >= stacks-1 || z >= smallHoleLayers + largeHoleLayers) return;
    var unitsPerMM = 100/25.4*ratio; // 100 units = 1 inch at 8x10
    var r = (z < smallHoleLayers ? smallHoleMM : largeHoleMM)/2*unitsPerMM;

    // Side holes: circles
    layerEtch = new Path.Circle(new Point(framewidth/2, framewidth), r)
    cut(z,layerEtch)

    layerEtch = new Path.Circle(new Point(wide-framewidth/2, framewidth), r)
    cut(z,layerEtch)

    // Center hole: rounded slot, twice as wide as it is tall
    layerEtch = new Path.Rectangle(new Point(wide/2, framewidth/2),new Size(r*4, r*2), r)
    layerEtch.position = new Point(wide/2,framewidth/2);   
    cut(z,layerEtch)
}




//--------- Interaction functions -----------------------
var interactiontext = "Interactions\nB = Blueprint mode\nV = Export SVG\nP = Export PNG\nC = Export colors as TXT\nE = Show layers\nF = Add floating frame\nL = Format for plotting"

view.onDoubleClick = function(event) {
    alert(interactiontext);
    console.log(project.exportJSON());
    //canvas.toBlob(function(blob) {saveAs(blob, tokenData.hash+'.png');});
};

document.addEventListener('keypress', (event) => {

       //Save as SVG 
       if(event.key == "v") {
            var url = "data:image/svg+xml;utf8," + encodeURIComponent(paper.project.exportSVG({asString:true}));
            var key = [];for (l=stacks;l>0;l--){key[stacks-l] = colors[l-1].Name;}; 
            var svg1 = "<!--"+key+"-->" + paper.project.exportSVG({asString:true})
            var url = "data:image/svg+xml;utf8," + encodeURIComponent(svg1);
            var link = document.createElement("a");
            link.download = fileName;
            link.href = url;
            link.click();
            }


        if(event.key == "f") {
            floatingframe();
            
        }
        
        if(event.key == "1") {
            frameColor = {"Hex":"#4C46380", "Name":"Black"};
            fileName = "FramedBlack-"+$fx.hash;
            woodframe.style = {fillColor: frameColor.Hex}
        }
        if(event.key == "2") {
            frameColor = {"Hex":"#f9f9f9","Name":"White"};
            fileName = "FramedWhite-"+$fx.hash;
            woodframe.style = {fillColor: frameColor.Hex}
        }
        if(event.key == "3") {
            frameColor = {"Hex":"#60513D","Name":"Walnut"};
            fileName = "FramedWalnut-"+$fx.hash;
            woodframe.style = {fillColor: frameColor.Hex}
        }
        if(event.key == "4") {
            frameColor = {"Hex":"#ebd9c0","Name":"Maple"};
            fileName = "FramedMaple-"+$fx.hash;
            woodframe.style = {fillColor: frameColor.Hex}
        }
            
        if(event.key == "V") {
            fileName = "Vector-"+$fx.hash;
        }  


       //Format for Lightburn
       if(event.key == "b") {
        fileName = "blueprint-"+$fx.hash;
            for (z=0;z<stacks;z++){
                sheet[z].style = {fillColor: null,strokeWidth: .1,strokeColor: lightburn[stacks-z-1].Hex,shadowColor: null,shadowBlur: null,shadowOffset: null}
                sheet[z].selected = true;}
            }

       //Format for plotting
       if(event.key == "l") {
            fileName = "Plotting-"+$fx.hash;

            for (z=0;z<stacks;z++){
            sheet[z].style = {fillColor: null,strokeWidth: .1,strokeColor: plottingColors[stacks-z-1].Hex,shadowColor: null,shadowBlur: null,shadowOffset: null}
            sheet[z].selected = true;
            }
        
            for (z=0;z<stacks;z++){
                if (z<stacks-1){
                    for (zs=z+1;zs<stacks;zs++){
                        var old = sheet[z];
                        sheet[z] = clipSubtract(sheet[z], sheet[zs]);
                        old.remove();
                    }
                }
                console.log("optimizing")
            }
        }

        //new hash
        if(event.key == " ") {
            setquery("fxhash",null);
            location.reload();
            }

        //help
       if(event.key == "h" || event.key == "/") {
            alert(interactiontext);
            }
             
        //Save as PNG
        if(event.key == "p") {
            canvas.toBlob(function(blob) {saveAs(blob, fileName+'.png');});
            }

        //Export colors as txt
        if(event.key == "c") {
            content = JSON.stringify(features,null,2);
            console.log(content);
            var filename = "Colors-"+$fx.hash + ".txt";
            var blob = new Blob([content], {type: "text/plain;charset=utf-8"});
            saveAs(blob, filename);
            }

        //send to studio.shawnkemp.art
        if(event.key == "s") {
            sendAllExports()
            }  

       //Explode the layers     
       if(event.key == "e") {   
            //floatingframe();  
            h=0;t=0;maxwidth=3000;
               for (z=0; z<sheet.length; z++) { 
               sheet[z].scale(1000/2300)   
               sheet[z].position = new Point(wide/2,high/2);        
                    sheet[z].position.x += wide*h;
                    sheet[z].position.y += high*t;
                    sheet[z].selected = true;
                    if (wide*(h+2) > panelWide) {maxwidth=wide*(h+1);h=0;t++;} else{h++};
                    }  
            paper.view.viewSize.width = maxwidth;
            paper.view.viewSize.height = high*(t+1);
           }
 
}, false); 
}