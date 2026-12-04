(() => {
  'use strict';

  const labels = Object.freeze({
    classic: 'Классика',
    clown: 'Клоун',
    fisher: 'Рыбак',
    night: 'Ночной стрим',
    office: 'Офисный босс',
    donghua: 'Нефритовое облако'
  });
  const valid = key => Object.prototype.hasOwnProperty.call(labels,key);
  const atlases = new Map();
  const files = Object.keys(labels).filter(key => key !== 'classic');
  files.push('clown-portrait');
  const modelImages = files.flatMap(key => [key,key + '-blink']).map(key => {
    const image = new Image();
    atlases.set(key,image);
    return new Promise(resolve => {
      image.onload = resolve;
      image.onerror = () => {
        console.warn('Не удалось открыть спрайты образа:',key);
        resolve();
      };
      const prefix = key.startsWith('clown-portrait') ? '' : 'model-';
      image.src = prefix + key + '.png?v=4';
    });
  });

  const ready = Promise.all(modelImages);

  // The drawn atlases have three poses per character. The classic sprites
  // also have separate blink frames, which map to their matching pose here.
  const pose = [[0,0,1],[1,2,2]];

  function populate(select){
    for(const [value,label] of Object.entries(labels)) select.add(new Option(label,value));
  }



  // Coordinates are measured on the unscaled 512px sprite frames.
  const mouthBounds = {
    classic: [[325,269,47,4],[320,263,52,26],[317,262,56,48]],
    fisher:  [[317,252,43,4],[308,246,48,27],[315,241,46,40]],
    night:   [[332,255,43,4],[323,249,51,27],[320,243,55,48]],
    office:  [[329,253,43,5],[324,248,47,24],[315,244,56,46]],
    donghua: [[328,221,32,4],[325,219,32,19],[320,211,40,37]]
  };
  const stableFrames = new WeakMap();
  const portraitMouth = [null,[362,376,169,96],[355,372,175,136]];

  function stableFace(source,column,row,skin,expression,closingEyes){
    let frames = stableFrames.get(source);
    if(!frames){
      frames = new Map();
      stableFrames.set(source,frames);
    }
    const key = [skin,column,row,closingEyes].join(':');
    if(frames.has(key)) return frames.get(key);

    const frame = document.createElement('canvas');
    const portrait = skin === 'clown';
    frame.width = source.naturalWidth/3;
    frame.height = source.naturalHeight/(portrait ? 1 : 2);
    const ctx = frame.getContext('2d');
    const neutralColumn = skin === 'classic' && closingEyes ? 1 : 0;
    ctx.drawImage(source,neutralColumn*frame.width,0,frame.width,frame.height,0,0,frame.width,frame.height);

    if(expression){
      const [mx,my,mw,mh] = (portrait ? portraitMouth : mouthBounds[skin])[expression];
      const margin = portrait ? 13 : 8;
      const patch = document.createElement('canvas');
      patch.width = mw+margin*2;
      patch.height = mh+margin*2;
      const part = patch.getContext('2d');
      const left = mx-margin, top = my-margin;
      part.drawImage(source,column*frame.width+left,row*frame.height+top,patch.width,patch.height,0,0,patch.width,patch.height);

      part.globalCompositeOperation = 'destination-in';
      part.translate(patch.width/2,patch.height/2);
      part.scale(patch.width/2,patch.height/2);
      const edge = part.createRadialGradient(0,0,0,0,0,1);
      edge.addColorStop(0,'#000');
      edge.addColorStop(0.77,'#000');
      edge.addColorStop(1,'#0000');
      part.fillStyle = edge;
      part.fillRect(-1,-1,2,2);
      ctx.drawImage(patch,left,top);
    }

    frames.set(key,frame);
    return frame;
  }


  // Left and right attachment points and the clasp in each native duck frame.
  const jadeNeck = [
    [152,317,186,312,183,327],
    [152,316,186,311,182,326],
    [153,322,184,317,184,333],
    [152,323,185,318,183,334],
    [148,324,181,321,181,335],
    [149,323,181,320,181,334]
  ];

  function drawJadeMedal(ctx,column,row,x,y,width,height,angle=0){
    const [leftX,leftY,rightX,rightY,claspX,claspY] = jadeNeck[row*3+column];
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(width/512,height/512);
    ctx.lineCap = ctx.lineJoin = 'round';

    // Only the front of the cord is visible. Both ends tuck under the neck.
    ctx.beginPath();
    ctx.moveTo(leftX,leftY);
    ctx.bezierCurveTo(leftX+6,leftY+5,claspX-9,claspY+2,claspX,claspY);

    ctx.strokeStyle = '#283126';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = '#699673';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.setLineDash([1,3]);
    ctx.strokeStyle = '#c1d89d';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.setLineDash([]);

    // Round the visible right strap into the neck. The last pixels tuck underneath.
    ctx.beginPath();
    ctx.moveTo(claspX,claspY);
    ctx.bezierCurveTo(claspX+5,claspY-1,rightX+2,rightY+5,rightX,rightY);
    for(const [width,color,dashed] of [[4.6,'#283126',false],[2.8,'#699673',false],[1.1,'#c1d89d',true]]){
      const edge = ctx.createLinearGradient(claspX,claspY,rightX,rightY);
      edge.addColorStop(0,color);
      edge.addColorStop(0.72,color);
      edge.addColorStop(1,color+'00');
      ctx.setLineDash(dashed ? [1,3] : []);
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.translate(claspX,claspY);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0,4,3.3,5.1,0,0,Math.PI*2);
    ctx.fillStyle = '#f7c951';
    ctx.fill();
    ctx.strokeStyle = '#302519';
    ctx.lineWidth = 1.7;
    ctx.stroke();

    for(const [radius,shade] of [[18.5,'#30251b'],[17,'#c38537'],[15.1,'#fbd069'],[12.4,'#76542f'],[10.6,'#276654']]){
      ctx.beginPath();
      ctx.arc(0,25,radius,0,Math.PI*2);
      ctx.fillStyle = shade;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0,25,14,3.62,4.92);
    ctx.strokeStyle = '#fff0af';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7,27);
    ctx.bezierCurveTo(-8,24,-5,23,-3,24);
    ctx.bezierCurveTo(-4,19,2,18,3,22);
    ctx.bezierCurveTo(8,21,9,27,5,28);
    ctx.bezierCurveTo(3,28,2,26,4,25);
    ctx.moveTo(-6,30);
    ctx.quadraticCurveTo(-1,29,3,30);
    ctx.strokeStyle = '#f6c95d';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
  }


  function draw(ctx,img,column,row,skin,layer,x,y,width,height,medalAngle=0){
    const closingEyes = (row === 0 && column === 1) || (row === 1 && column !== 1);
    const expression = pose[row][column];
    if(skin === 'donghua' && layer === 'duck'){
      const w = img.naturalWidth/3, h = img.naturalHeight/2;
      ctx.drawImage(img,column*w,row*h,w,h,x,y,width,height);
      if(medalAngle !== null) drawJadeMedal(ctx,column,row,x,y,width,height,medalAngle);
      return;
    }
    if(skin === 'clown' && layer === 'human'){
      const portrait = atlases.get(closingEyes ? 'clown-portrait-blink' : 'clown-portrait');
      if(portrait?.complete && portrait.naturalWidth){
        const frame = stableFace(portrait,expression,0,'clown',expression,closingEyes);
        ctx.drawImage(frame,x+width*0.06,y,width*0.96,height*0.96);
        return;
      }
    }
    const blink = closingEyes ? atlases.get(skin + '-blink') : null;
    const atlas = blink?.complete && blink.naturalWidth ? blink : atlases.get(skin);
    if(layer === 'human'){
      const drawn = atlas?.complete && atlas.naturalWidth;
      const frame = drawn ? stableFace(atlas,expression,0,skin,expression,closingEyes)
        : stableFace(img,column,row,'classic',expression,closingEyes);
      ctx.drawImage(frame,x,y,width,height);
      return;
    }
    if(atlas?.complete && atlas.naturalWidth){
      const w = atlas.naturalWidth / 3, h = atlas.naturalHeight / 2;
      const col = pose[row][column], layerRow = layer === 'human' ? 0 : 1;
      ctx.drawImage(atlas,col*w,layerRow*h,w,h,x,y,width,height);
      return;
    }
    const w = img.naturalWidth / 3, h = img.naturalHeight / 2;
    ctx.drawImage(img,column*w,row*h,w,h,x,y,width,height);
  }

  window.DuckSkins = Object.freeze({valid,populate,draw,drawJadeMedal,ready});
})();
