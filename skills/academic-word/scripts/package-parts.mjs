// academic-word · 包部件公共模块（.rels / [Content_Types] / docProps / settings / fontTable）
// 集中成一份正确副本——SKILL.md §1.7 实测坑：这些部件手写极易抄错命名空间，逐字对照本模块，不凭记忆重打。
import fs from 'fs';
import path from 'path';

export const NS = `<w:document xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" mc:Ignorable="">`;

export function writeDotRels(dir) {
  fs.writeFileSync(path.join(dir, '_rels', '.rels'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rIdCore" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rIdApp" Type="http://schemas.openxmlformats.org/package/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`);
}

export function writeDocProps(dir, title) {
  fs.mkdirSync(path.join(dir, 'docProps'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'docProps', 'core.xml'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${esc(title)}</dc:title><dc:creator>academic-word skill</dc:creator><cp:lastModifiedBy>academic-word skill</cp:lastModifiedBy></cp:coreProperties>`);
  fs.writeFileSync(path.join(dir, 'docProps', 'app.xml'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Microsoft Office Word</Application></Properties>`);
}

// mediaExts：正文实际出现的媒体扩展名数组（['png']）；numbering/footer 按需挂 Override
export function writeContentTypes(dir, { numbering = false, footer = false, mediaExts = [] } = {}) {
  const CT_MAP = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', tif: 'image/tiff', tiff: 'image/tiff', bmp: 'image/bmp', emf: 'image/x-emf', wmf: 'image/x-wmf' };
  const mediaDefaults = mediaExts.map(ext => `<Default Extension="${ext}" ContentType="${CT_MAP[ext] || 'application/octet-stream'}"/>`).join('');
  const numberingOverride = numbering ? `<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>` : '';
  const footerOverride = footer ? `<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>` : '';
  fs.writeFileSync(path.join(dir, '[Content_Types].xml'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${mediaDefaults}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>${numberingOverride}<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/>${footerOverride}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
}

export function writeSettings(dir) {
  fs.writeFileSync(path.join(dir, 'word', 'settings.xml'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/><w:defaultTabStop w:val="420"/><w:characterSpacingControl w:val="compressPunctuation"/></w:settings>`);
}

// fonts：字体名数组（含中文字体）
export function writeFontTable(dir, fonts) {
  const PANOSE = {
    '宋体': '<w:panose1 w:val="02010600030101010101"/><w:charset w:val="86"/>',
    '黑体': '<w:panose1 w:val="02010609060101010101"/><w:charset w:val="86"/>',
    '华文中宋': '<w:panose1 w:val="02010600040101010101"/><w:charset w:val="86"/>',
    'Times New Roman': '<w:panose1 w:val="02020603050405020304"/><w:charset w:val="00"/>',
    'Cambria Math': '<w:panose1 w:val="02040503050506020204"/><w:charset w:val="00"/>',
  };
  const items = fonts.map(n => `<w:font w:name="${n}">${PANOSE[n] || ''}<w:family w:val="auto"/><w:pitch w:val="default"/></w:font>`).join('');
  fs.writeFileSync(path.join(dir, 'word', 'fontTable.xml'), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:fonts xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${items}</w:fonts>`);
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
