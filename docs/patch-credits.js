// Patch credits overlay: a small "i" button, bottom left, that toggles the game's credits.
// Fill C below (scripts/fork.mjs does it). The source is plain text: the sandbox blocks new tabs.
(() => {
	const C = {
		title: 'Timberfall',
		author: 'Patch (원작) · 비공식 한글판',
		license: '코드 MIT. 물리: Steven Bobyn의 three-avbd (MIT). 텍스처·하늘빛 CC0 (Poly Haven). 이 한글판에는 Sonniss 녹음 음원이 포함되어 있지 않습니다(합성음과 음악만 사용). 전체 목록은 CREDITS.md 참고',
		source: 'three-avbd: github.com/sbobyn/three-avbd (MIT) · three.js (MIT)',
		added: '원작: https://patch.gg/games/blendi/timberfall',
	};
	const root = document.createElement('div');
	root.style.cssText = 'position:fixed;left:10px;bottom:10px;z-index:2147483647;pointer-events:none;font:13px/1.4 system-ui,'Noto Sans KR',sans-serif;color:#eef';
	const btn = document.createElement('button');
	btn.type = 'button';
	btn.textContent = 'i';
	btn.setAttribute('aria-label', '크레딧');
	btn.style.cssText = 'pointer-events:auto;width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,.45);background:rgba(10,16,24,.45);color:#fff;font:italic 600 14px/22px Georgia,serif;padding:0;cursor:pointer;opacity:.55';
	const panel = document.createElement('div');
	panel.hidden = true;
	panel.style.cssText = 'pointer-events:auto;position:absolute;left:0;bottom:32px;width:280px;padding:10px 12px;border-radius:8px;background:rgba(10,16,24,.88);border:1px solid rgba(255,255,255,.18);user-select:text';
	const line = (text, css) => {
		const p = document.createElement('div');
		p.textContent = text;
		if (css) p.style.cssText = css;
		panel.appendChild(p);
	};
	line(C.title, 'font-weight:700;font-size:15px');
	line('제작: ' + C.author);
	line('라이선스: ' + C.license);
	line('출처: ' + C.source, 'word-break:break-all');
	line(C.added, 'margin-top:6px;opacity:.7');
	btn.addEventListener('click', () => {
		panel.hidden = !panel.hidden;
		btn.style.opacity = panel.hidden ? '.55' : '1';
	});
	btn.addEventListener('mouseenter', () => (btn.style.opacity = '1'));
	btn.addEventListener('mouseleave', () => (btn.style.opacity = panel.hidden ? '.55' : '1'));
	const stop = (e) => e.stopPropagation();
	for (const el of [btn, panel])
		for (const t of ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click', 'dblclick', 'pointerdown', 'pointerup', 'pointermove', 'mousemove', 'wheel', 'contextmenu', 'touchstart', 'touchend'])
			el.addEventListener(t, stop);
	btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); btn.click(); } });
	root.append(panel, btn);
	(document.body || document.documentElement).appendChild(root);
})();
