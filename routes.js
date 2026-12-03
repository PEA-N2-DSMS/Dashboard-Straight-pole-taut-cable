'use strict';
const el=id=>document.getElementById(id),safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const number=n=>n.toLocaleString('th-TH',{maximumFractionDigits:2});
let jobs=[],shown=[],selected=null,map,layer;
function distance(j){return j.km===null?'ไม่ระบุระยะทางในไฟล์':number(j.km)+' กม.';}
function choose(j){selected=j.pt;draw(false);const item=layer.getLayers().find(x=>x.jobId===j.pt);if(item&&item.getBounds().isValid())map.fitBounds(item.getBounds(),{padding:[30,30],maxZoom:16});el('detail').style.display='block';el('detail').innerHTML='<h3>'+safe(j.pt)+' · '+distance(j)+'</h3><b>'+safe(j.name)+'</b><p>'+safe(j.description)+'</p><p>ระยะทางตาม KMZ: '+distance(j)+' | ระยะรวมแนวพิกัด: '+number(j.geometryKm)+' กม. (อาจมีแนวซ้อนหรือแขนง จึงไม่ใช่ระยะขับรถ)</p><p>จุดสำรวจ '+j.points.length+' จุด · ข้อมูลยังไม่ยืนยันการจับคู่กับ 12 จุดรวมงาน</p>';list();}
function list(){el('list').innerHTML=shown.map(j=>'<button class="job '+(selected===j.pt?'active':'')+'" data-pt="'+j.pt+'"><b>'+safe(j.pt)+'</b> · '+distance(j)+'<small>'+safe(j.name)+'</small><small>สายป้อน '+safe(j.feeder||'ไม่ระบุ')+' · '+j.points.length+' จุดสำรวจ</small></button>').join('')||'<p>ไม่พบเส้นทางตามตัวกรอง</p>';}
function draw(fit){layer.clearLayers();shown.forEach(j=>{const index=jobs.indexOf(j),color=selected===j.pt?'#ec7b00':'hsl('+(index*137.5%360)+',65%,42%)';const group=L.featureGroup();group.jobId=j.pt;j.lines.forEach(line=>L.polyline(line.map(p=>[p[1],p[0]]),{color,weight:selected===j.pt?6:3,opacity:selected&&selected!==j.pt?.35:.85}).on('click',()=>choose(j)).bindTooltip(safe(j.pt)+' · '+distance(j)).addTo(group));if(el('points').checked)j.points.forEach(p=>L.circleMarker([p.coordinate[1],p.coordinate[0]],{radius:4,color,fillOpacity:.8}).bindPopup('<b>'+safe(j.pt)+' · '+safe(p.name)+'</b><p style="white-space:pre-wrap">'+safe(p.description)+'</p>').addTo(group));group.addTo(layer);});if(fit&&layer.getBounds().isValid())map.fitBounds(layer.getBounds(),{padding:[20,20]});}
function filter(){const q=el('q').value.trim().toLowerCase(),f=el('feeder').value;shown=jobs.filter(j=>(!q||(j.pt+' '+j.name+' '+j.description).toLowerCase().includes(q))&&(!f||j.feeder===f));selected=null;el('detail').style.display='none';el('summary').textContent=shown.length+' / '+jobs.length+' งาน · ระยะทางตาม KMZ รวม '+number(shown.reduce((s,j)=>s+(j.km||0),0))+' กม. (อาจมีเส้นทางซ้อนกัน)';list();draw(true);}
function addAdministrativeLabels(hybrid) {
  const pane = map.createPane('administrative-labels');
  pane.style.zIndex = '620';
  pane.style.pointerEvents = 'none';
  const layer = L.layerGroup().addTo(hybrid);
  const measure = document.createElement('canvas').getContext('2d');
  const prefixes = {province:'จ.', district:'อ.', subdistrict:'ต.'};
  const sizes = {province:20, district:17, subdistrict:15};
  let labels;
  let request;

  function drawLabels() {
    if (!labels || !map.hasLayer(hybrid)) return;
    layer.clearLayers();
    const zoom = map.getZoom();
    const level = zoom < 9 ? 'province' : zoom < 12 ? 'district' : 'subdistrict';
    const size = sizes[level];
    const viewport = map.getSize();
    const occupied = [];
    measure.font = '700 ' + size + 'px Tahoma, sans-serif';

    for (const [name, lat, lng] of labels[level]) {
      const point = map.latLngToContainerPoint([lat, lng]);
      const text = name.startsWith('เขต ') ? name : prefixes[level] + name;
      const halfWidth = measure.measureText(text).width / 2 + 8;
      const halfHeight = size * 0.8;
      const box = [point.x - halfWidth, point.y - halfHeight, point.x + halfWidth, point.y + halfHeight];
      if (box[0] < 0 || box[1] < 0 || box[2] > viewport.x || box[3] > viewport.y) continue;
      if (occupied.some(other => box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1])) continue;
      occupied.push(box);
      const content = document.createElement('span');
      content.textContent = text;
      L.tooltip({pane:'administrative-labels', direction:'center', opacity:1,
        className:'administrative-label administrative-label--' + level})
        .setLatLng([lat, lng]).setContent(content).addTo(layer);
    }
  }

  map.on('moveend resize', drawLabels);
  hybrid.on('add', () => {
    if (labels) {
      drawLabels();
    } else if (!request) {
      request = fetch('assets/administrative-labels.json?v=20261203-5').then(response => {
        if (!response.ok) throw Error('โหลดชื่อเขตการปกครองไม่สำเร็จ');
        return response.json();
      }).then(data => {
        labels = data;
        drawLabels();
      }).catch(() => {
        request = null;
        if (map.hasLayer(hybrid)) el('error').textContent = 'โหลดชื่อเขตการปกครองไม่สำเร็จ';
      });
    }
  });
}

function addBasemaps() {
  const streetUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
  const satelliteMaxZoom = 17;
  const streetOptions = {maxZoom:19, attribution:'© OpenStreetMap contributors'};
  const street = L.tileLayer(streetUrl, streetOptions).addTo(map);
  const imagery = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxZoom:satelliteMaxZoom,
    attribution:'Tiles © Esri and imagery providers',
    zIndex:1
  });
  // Reuse the street tiles so roads, district boundaries and province boundaries match.
  const hybridStreetPane = map.createPane('hybrid-streets');
  hybridStreetPane.style.zIndex = '250';
  hybridStreetPane.style.pointerEvents = 'none';
  hybridStreetPane.style.clipPath = 'polygon(0 0, 0 0, 0 0)';
  const streetOverlay = L.tileLayer(streetUrl, {
    ...streetOptions, maxZoom:satelliteMaxZoom, opacity:0.48, pane:'hybrid-streets'
  });
  const boundaryPane = map.createPane('administrative-boundaries');
  boundaryPane.style.zIndex = '350';
  boundaryPane.style.pointerEvents = 'none';
  const boundaries = L.layerGroup();
  const hybrid = L.layerGroup([imagery, streetOverlay, boundaries], {
    attribution:'เส้นทึบสีเหลือง: เขตจังหวัด · เส้นประสีขาว: เขตอำเภอ · เส้นฟ้า: เขต กฟฟ. น่าน · 8 จังหวัดในพื้นที่งาน · <a href="https://www.geoboundaries.org/">geoBoundaries</a> · ชื่อ: <a href="assets/thai-province-data-LICENSE.txt">Kongvut Sangkla</a>'
  });
  addAdministrativeLabels(hybrid);
  let boundaryRequest;

  hybrid.on('add', () => {
    if (boundaryRequest) return;
    boundaryRequest = Promise.all(['districts', 'provinces'].map(async level => {
      const response = await fetch('assets/thailand-' + level + '.geojson?v=20261203-5');
      if (!response.ok) throw Error('โหลดเส้นแบ่งเขตจังหวัดและอำเภอไม่สำเร็จ');
      return response.json();
    })).then(([districts, provinces]) => {
      // Raster street tiles include their own boundaries, so limit them to the same area.
      const polygons = provinces.features.flatMap(({geometry}) =>
        geometry.type === 'MultiPolygon' ? geometry.coordinates : [geometry.coordinates]);
      const clipStreetTiles = () => {
        if (!map.hasLayer(hybrid)) return;
        const path = polygons.flatMap(polygon => polygon.map(ring => {
          const points = ring.map(([lng, lat]) => map.latLngToLayerPoint([lat, lng]));
          return 'M' + points.map(({x, y}) => x + ' ' + y).join('L') + 'Z';
        })).join('');
        hybridStreetPane.style.clipPath = 'path(evenodd, "' + path + '")';
      };
      map.on('zoom viewreset', clipStreetTiles);
      hybrid.on('add', clipStreetTiles);
      clipStreetTiles();

      const options = {pane:'administrative-boundaries', interactive:false, fill:false};
      const districtDash = '5 5';
      L.geoJSON(districts, {...options, style:feature => ({color:'#17212b', weight:3.6, dashArray:feature.properties?.serviceArea ? null : districtDash})}).addTo(boundaries);
      L.geoJSON(districts, {...options, style:feature => feature.properties?.serviceArea
        ? {color:'#63e8ff', weight:2.4}
        : {color:'#fff', weight:1.5, dashArray:districtDash}}).addTo(boundaries);
      L.geoJSON(provinces, {...options, style:{color:'#17212b', weight:5}}).addTo(boundaries);
      L.geoJSON(provinces, {...options, style:{color:'#ffe16a', weight:2.7}}).addTo(boundaries);
    }).catch(() => {
      boundaryRequest = null;
      if (map.hasLayer(hybrid)) el('error').textContent = 'โหลดเส้นแบ่งเขตจังหวัดและอำเภอไม่สำเร็จ';
    });
  });
  L.control.layers({'แผนที่ถนน':street, 'ดาวเทียม + แผนที่ถนน':hybrid}, null, {autoZIndex:false}).addTo(map);
  L.control.scale({imperial:false}).addTo(map);

  const showTileError = () => {
    el('error').textContent = 'โหลดแผนที่พื้นหลังบางส่วนไม่ได้ แต่ยังแสดงแนวเส้นทางได้';
  };
  [street, imagery, streetOverlay].forEach(tiles => tiles.on('tileerror', showTileError));
  map.on('baselayerchange', ({layer: basemap}) => {
    el('error').textContent = '';
    map.setMaxZoom(basemap === hybrid ? satelliteMaxZoom : streetOptions.maxZoom);
  });
}
async function start(){try{if(!window.L)throw Error('โหลดเครื่องมือแผนที่ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วโหลดหน้าใหม่');map=L.map('map',{preferCanvas:true}).setView([17.4,99.8],7);addBasemaps();layer=L.featureGroup().addTo(map);const response=await fetch('routes-data.json?v=20261116');if(!response.ok)throw Error('โหลดข้อมูลเส้นทางไม่สำเร็จ');jobs=await response.json();el('feeder').innerHTML+=[...new Set(jobs.map(j=>j.feeder))].filter(Boolean).sort().map(f=>'<option>'+safe(f)+'</option>').join('');filter();el('q').oninput=filter;el('feeder').onchange=filter;el('points').onchange=()=>draw(false);el('all').onclick=()=>{selected=null;el('detail').style.display='none';list();draw(true);};el('list').onclick=e=>{const b=e.target.closest('[data-pt]');if(b)choose(jobs.find(j=>j.pt===b.dataset.pt));};new ResizeObserver(()=>map.invalidateSize()).observe(el('map'));}catch(e){el('error').textContent=e.message;el('summary').textContent='ไม่สามารถแสดงแผนที่ได้';}}
start();
