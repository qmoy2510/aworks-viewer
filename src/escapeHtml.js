'use strict';
// 글자가 화면 코드로 읽히지 않게 기호를 바꾼다.
module.exports = (text) => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
