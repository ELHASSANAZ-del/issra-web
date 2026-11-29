// Filtre instantane d une liste de liens (sans accents, sans casse).
const q = document.getElementById("q"), li = [...document.querySelectorAll("#liste li")], vide = document.getElementById("vide");
const n = (x) => x.normalize("NFD").replace(/[\u0300-\u036f'’\s-]/g, "").toLowerCase();
const cles = li.map((e) => n(e.textContent));
q?.addEventListener("input", () => { const s = n(q.value.trim()); let k = 0; li.forEach((e, i) => { const o = !s || cles[i].includes(s); e.hidden = !o; if (o) k++; }); vide.hidden = k > 0; });
