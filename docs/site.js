(async()=>{
const catalogRequest=fetch("https://qtwjszcmlwbetgabxxnu.supabase.co/functions/v1/studio/catalog",{signal:AbortSignal.timeout(6000)}).then(r=>{
  if(!r.ok) throw Error("Catalog unavailable");
  return r.json();
}).catch(()=>fetch("/Arunachalam-Haute-Couture/catalog.json").then(r=>r.json()));
const main = document.querySelector("main");
const page = location.pathname.slice(27).replaceAll("/", "") || "home";
const menu = document.querySelector(".menu");
const header = document.querySelector("header");
const params = new URLSearchParams(location.search);
const chat = "https://wa.me/919746324154";
const studioContacts = `<div class="studio-contacts">
  <a href="tel:+919746324154">+91 97463 24154</a>
  <a href="tel:+917907737524">+91 79077 37524</a>
  <a href="mailto:arunachalamhautecouture@gmail.com">arunachalamhautecouture@gmail.com</a>
</div>`;
const catalog = await catalogRequest;
const slots = Object.fromEntries(catalog.images.map(item => [item.id,item.photo]));
const image = name => name.startsWith("https://") ? name : "/Arunachalam-Haute-Couture/images/" + (slots[name] || name) + ".webp";
for (const room of ["gown-room","blouse-room"]) {
  document.documentElement.style.setProperty("--"+room, 'url("'+image(room)+'")');
}
const escapeText = value => value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
const fitting = (subject, label = "Book a custom fitting") =>
  '<a class="cta" href="/Arunachalam-Haute-Couture/contact/?piece=' + encodeURIComponent(subject) + '">' + label + '</a>';

document.body.className = page;
for (const link of document.querySelectorAll("nav a")) {
  if ((link.pathname.slice(27).replaceAll("/", "") || "home") === page) {
    link.setAttribute("aria-current", "page");
    if (page !== "home") document.title = link.textContent + " | " + document.title;
  }
}
function toggleMenu(open) {
  header.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => toggleMenu(!header.classList.contains("open"));
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && header.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
document.addEventListener("click", event => {
  if (!header.contains(event.target)) toggleMenu(false);
});

const looks = {};
for (const kind of ["gown","blouse"]) {
  looks[kind] = catalog.images.filter(item => item.id.startsWith(kind) && item.occasion)
    .map(item => [item.name,item.occasion,item.detail]);
}

function showLook(kind, index) {
  const [name, occasions, details] = looks[kind][index];
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "look-name");
  dialog.innerHTML = `<button class="dismiss" aria-label="Close details">×</button>
    <img src="${image(kind+index)}" alt="${escapeText(name)}">
    <div><h2 id="look-name">${escapeText(name)}</h2>
    <h3>Occasions</h3><p>${escapeText(occasions)}</p>
    <h3>Fabric &amp; details</h3><p>${escapeText(details)}. Ask the studio to confirm the exact fabric.</p>
    ${fitting(name)}</div>`;
  document.body.append(dialog);
  dialog.querySelector("button").onclick = () => dialog.close();
  dialog.addEventListener("click", event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}

function showcase(kind, title, subject, description, detail) {
  const section = document.createElement("section");
  section.className = "scene " + kind;
  const heading = kind === "gown" ? "h1" : "h2";
  section.innerHTML = `<div class="message"><${heading}>${title}</${heading}><p class="lead">${description}</p><div class="fitting-copy"><p class="detail">${detail}</p>${fitting(subject)}</div></div>
    <button class="display" aria-haspopup="dialog" aria-label="View details for ${subject.toLowerCase()}"></button>
`;
  main.append(section);
  const display = section.querySelector(".display");
  const frames = Array.from({length: 4}, (_, index) => {
    const frame = new Image();
    frame.alt = "";
    frame.fetchPriority = kind === "gown" && index === 0 ? "high" : "low";
    frame.src = image(kind + index);
    display.append(frame);
    return frame;
  });
  frames[0].className = "current";
  let current = 0;
  display.onclick = () => showLook(kind, current);
  let visible = false;
  let timer;
  function schedule() {
    clearInterval(timer);
    if (!visible || document.hidden || document.querySelector("#curtain:not([hidden])")) return;
    timer = setInterval(() => {
      const next = (current + 1) % frames.length;
      if (!frames[next].naturalWidth) return;
      frames[next].className = "current";
      frames[current].className = "";
      current = next;
    }, 3000);
  }
  Promise.allSettled(frames.map(frame => frame.decode())).then(() => {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      schedule();
    }).observe(section);
    document.addEventListener("visibilitychange", schedule);
    document.addEventListener("studio-open", schedule, {once:true});
  });
}

function intro(title, subtitle = "") {
  main.innerHTML = `<div class="intro"><h1>${title}</h1>${subtitle ? "<p>" + subtitle + "</p>" : ""}</div>`;
}
const pieces = catalog.collection.map(item => [item.photo,item.name,item.detail]);
function card(src, name, detail, action, overlay = "", logo = "") {
  return `<article><div class="photo ${overlay}"><img src="${image(src)}" alt="${escapeText(name)}">${logo ? `<img class="service-logo" src="${image(logo)}" alt="">` : ""}</div>
    <h2>${escapeText(name)}</h2><p>${escapeText(detail)}</p>${action}</article>`;
}
function collection() {
  intro("The Collection", "Bespoke gowns, traditional blouses and occasionwear");
  main.insertAdjacentHTML("beforeend", `<div class="tools"><div class="filters"></div>
    <select aria-label="Sort collection"><option value="">Featured order</option><option value="1">Name A–Z</option><option value="-1">Name Z–A</option></select></div>
    <div class="rows"></div>`);
  const categories = catalog.categories.filter(type => pieces.some(piece => piece[2] === type));
  const groups = categories.map(type => pieces.filter(piece => piece[2] === type));
  const featured = groups.map(items => items[Math.floor(Math.random() * items.length)]);
  for (let i = featured.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [featured[i], featured[j]] = [featured[j], featured[i]];
  }
  const sort = main.querySelector("select");
  const filters = main.querySelector(".filters");
  const rows = main.querySelector(".rows");
  const reveal = 'IntersectionObserver' in window && new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("revealed");
      reveal.unobserve(entry.target);
    }
  });
  function row(title, items) {
    const ordered = [...items];
    if (sort.value) ordered.sort((a,b) => Number(sort.value) * a[1].localeCompare(b[1]));
    const cards = ordered.map(([id,name,type]) =>
      card(id, name, type, fitting(name,"Enquire"))).join("");
    return `<section class="row"><h2>${escapeText(title)}</h2><div class="cards">${cards}</div></section>`;
  }
  for (const label of ["All pieces", ...categories]) {
    const button = document.createElement("button");
    button.textContent = label;
    button.onclick = () => {
      for (const item of filters.children) item.setAttribute("aria-pressed", item === button);
      for (const section of rows.children) {
        section.hidden = label !== "All pieces" && section.querySelector("h2").textContent !== label;
        if (reveal && !section.hidden) {
          section.querySelectorAll("article").forEach(item => {
            item.classList.remove("revealed");
            reveal.observe(item);
          });
        }
      }
    };
    filters.append(button);
  }
  function render() {
    if (reveal) reveal.disconnect();
    const active = filters.querySelector('[aria-pressed="true"]') || filters.firstElementChild;
    rows.innerHTML = row("Featured pieces", featured.slice(0,4)) +
      categories.map((type,index) => row(type, groups[index])).join("");
    active.click();
  }
  sort.onchange = render;
  render();
}

function services() {
  intro("Our Services", "Custom stitching, bridal wear, Aari embroidery and saree pre-pleating");
  main.insertAdjacentHTML("beforeend", '<div class="cards">' + catalog.services.map(
    item => card(item.photo,item.name,item.detail,fitting(item.name,item.label || "Enquire"),item.room,item.logo)
  ).join("") + '</div>');
}
function about() {
  intro("Our Story");
  main.insertAdjacentHTML("beforeend", `<section class="story">
    <img src="${image('studio2')}" alt="Garment work at the cutting table">
    <div><h2>Heritage of Bespoke Craftsmanship</h2>
    <p>At Arunachalam Haute Couture in Thoraipakkam, Chennai, a conversation about your occasion starts the design. From the curve of a blouse back to the fall of an evening gown, we shape each detail around how you want to feel.</p>
    ${fitting("Custom tailoring")}</div></section>
    <section class="atelier" aria-labelledby="team-title">
      <h2 id="team-title">Behind the <em>seams</em></h2>
      <div class="craft">
        <div class="tenure"><span>16</span> years in tailoring</div>
        <div><h3>Thirumalai</h3><p>Thirumalai shapes each pattern to your measurements. At the fitting, he adjusts the shoulder, sleeve and waist so you can move comfortably without losing the line of the garment.</p></div>
        <svg aria-hidden="true" viewBox="0 0 120 120"><circle cx="24" cy="74" r="13"/><circle cx="49" cy="98" r="12"/><path d="M35 80 Q46 82 55 58 L97 9 Q96 24 64 62 L53 87 M32 64 L60 53 L114 37 Q107 48 65 61 L37 75 M12 70 Q3 59 5 54"/><circle cx="59" cy="58" r="3"/></svg>
      </div>
      <div class="craft">
        <div class="tenure"><span>6</span> years in design</div>
        <div><h3>Sreya VR</h3><p>Sreya completed her studies in fashion design. She draws inspiration from your fabric, carrying details like a motif from a saree border into the embroidery on a blouse sleeve.</p></div>
        <svg aria-hidden="true" viewBox="0 0 120 120"><path d="M11 108 L94 14 Q103 5 108 11 Q113 16 103 24 Z M94 24 L103 15 M7 68 C4 7 84 68 99 20 C123 -18 119 101 71 95 C31 91 69 55 80 87 Q88 111 106 107"/></svg>
      </div>
    </section>`);
}
function contact() {
  intro("Contact Us", "Book a custom fitting or discuss a design");

}
if (page === "home") {
  showcase("gown", "Crafted to Celebrate", "Bespoke gowns", "Evening gowns shaped to your silhouette.", "Choose a neckline, a soft drape or a sweeping skirt for your next celebration.");
  showcase("blouse", "Traditional Blouse Stitching", "Traditional blouses", "Aari, zardosi and delicate threadwork", "Bring your saree to the studio. We’ll match the thread, shape the neckline and tailor the sleeves to your fit.");
  main.insertAdjacentHTML("beforeend", `<section class="home-story"><div class="story">
    <img loading="lazy" src="${image('studio2')}" alt="A designer marking fabric at the cutting table">
    <div><h2>Inside our Chennai studio</h2>
    <p>Before the first cut, we talk about the fit, the fabric and the occasion. A blouse neckline, the drape of a saree or the sweep of a gown gives us a starting point for a piece made around you.</p>
    <a class="cta" href="/Arunachalam-Haute-Couture/about/">Meet the team</a></div></div></section>`);
  main.insertAdjacentHTML("afterend", `<footer>
    <div><a class="brand" href="/Arunachalam-Haute-Couture/"><img class="studio-mark" src="/Arunachalam-Haute-Couture/images/boutique-logo.png" alt="">Arunachalam Haute Couture</a>
      <p>Thoraipakkam, Chennai</p>
      <a href="https://share.google/vmjHpFqRdfkdK2S2G">Get directions ↗</a>
    </div>
    <div class="footer-pages"><a href="/Arunachalam-Haute-Couture/collection/">Collection</a><a href="/Arunachalam-Haute-Couture/services/">Services</a>
      <a href="/Arunachalam-Haute-Couture/about/">About</a><a href="/Arunachalam-Haute-Couture/contact/">Contact</a></div>
    <div>${studioContacts}
      <div class="footer-social"><a href="${chat}">WhatsApp</a>
      <a aria-label="Instagram" href="https://www.instagram.com/arunachalam_haute_couture/"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.5"/><circle cx="18" cy="6" r="1" fill="currentColor"/></svg></a></div>
    </div>
  </footer>`);
} else {
  ({collection, services, about, contact})[page]();
}
if (page === "home") {
  const updateHeader = () => header.classList.toggle("scrolled", window.scrollY > 40);
  window.addEventListener("scroll", updateHeader, {passive:true});
  updateHeader();
}

document.body.insertAdjacentHTML("beforeend", `<a class="chat-link" href="${chat}" aria-label="Chat with Arunachalam Haute Couture on WhatsApp">
  <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path fill="none" stroke="currentColor" stroke-width="1.6" d="M4 17a9.4 9.4 0 1 1 3.3 3.2L2.5 21.5Z"/>
    <path d="M8 6.7c.5-.1 1-.1 1.2.4l1 2.3c.2.4-.2.9-.8 1.6-.2.2-.1.5.1.8a9 9 0 0 0 3.8 3.1c.4.2.6.1.8-.2l1-1.2c.2-.3.5-.3.9-.1l2.2 1c.4.2.3.9.1 1.5-.4 1.2-1.9 1.8-3.1 1.6-3.6-.6-8.5-4.6-8.8-8.1-.1-1.1.6-2.4 1.6-2.7Z"/>
  </svg>
</a>`);
const reviews = [
  ["Joshna", `Had such a wonderful experience with this boutique! ❤️

The blouse stitching was absolutely beautiful, especially considering it was done at the very last moment. Honestly, I didn’t expect the outcome to be this good! The fitting was perfect, and I felt so comfortable and confident wearing it. The pre-pleated saree was equally amazing — so easy to drape, comfortable to wear, and beautifully done. ✨

What made the experience even more special was their dedication and commitment. They went out of their way, stayed back for so long, and made sure everything was completed and delivered on time, even at the last moment. That kind of effort and care truly deserves appreciation.

I’m genuinely so happy that I chose your boutique. Thank you both for putting in so much effort and making everything so beautiful. It wasn’t just about getting an outfit stitched; it was about the care, attention and love you put into your work.

Definitely found my go-to boutique! Looking forward to getting many more outfits stitched here. Wishing you both lots of happiness and success! ❤️🌸`],
  ["Suriya", `Absolutely loved my experience with this boutique! ❤️ The blouse was stitched perfectly according to my measurements, with an excellent finish and great attention to detail. The fitting is spot on, and it's very comfortable to wear. What impressed me the most was how beautifully they transformed the model exactly as I requested. It was truly a perfect match between my expectations and the final outcome!
They were very friendly, kind, and welcoming throughout the process, making the entire experience even better.
I've tried other places before, but I haven't been this satisfied with their work. Very happy with the quality, fitting, and overall experience.`, "https://www.google.com/maps/contrib/109180530913925300816/reviews?hl=en-GB"],
  ["Lakshana Haribabu", `Had a really good experience with Swetha! She is very friendly and understood exactly what I wanted. The work was done really well, the fitting was perfect, and I got it on time as promised.

Really happy with how it turned out. Definitely a must-visit place!`],
  ["Sowndarya Sugumar", "Excellent stitching and perfect fitting! ❤️ The finishing is neat, elegant, and professional. They understand our preferences and deliver exactly what we expect. Highly satisfied with the quality and service. Definitely recommended! ✨"],
  ["Thanu Vijay", "I gave my saree blouse for stitching and requested delivery within 2 days. They delivered it on the promised date. The customer service was also very good and friendly. Overall, I had a nice experience."],
  ["Gayathri devi Ramachandran", "Good tailoring service! I got my blouse stitched here, and she did a really nice job. The fitting and stitching were perfect. Highly recommend her for blouse tailoring!"],
  ["Deepika K", "Excellent work and fitting, kind gesture and does a very neat work. All the blouses i stiched are done perfectly well."],
  ["Nivi Niveathitha", `Stitched to perfection. ✨
Perfect fitting and Fabolous customization ✨💗💗
Very unique design and so friendly 😇😇`],
  ["Kaviya Lakshmanan", "Perfect fit.Stitching was so perfect as I asked. Fully satisfied ❤️"],
  ["Devika Subbiah", "I had stitched my blouse with them , the fitting is perfect and they were friendly handling customers"],
  ["Jinisha Chandran", "Highly satisfied 🥰 perfect stitching and friendly approach, on time delivery... They made my dream outfit with lots of love.. Thank you so much.... Much appreciated. 🫂♥️"]
];

function reviewCard([name, message, profile]) {
  const words = name.split(" ");
  const initials = words[0][0] + (words.length > 1 ? words.at(-1)[0] : "");
  const card = document.createElement("figure");
  card.innerHTML = `<figcaption><span class="initials" aria-hidden="true">${initials}</span>
    <strong>${profile ? `<a href="${profile}">${escapeText(name)}</a>` : name}</strong>
    <span class="google-mark" aria-hidden="true">G</span></figcaption>
    <blockquote></blockquote><div class="review-bottom">Google review</div>`;
  const quote = card.querySelector("blockquote");
  quote.textContent = message;
  if (message.length > 185) {
    const excerpt = message.slice(0, message.lastIndexOf(" ", 165)).trimEnd() + "…";
    const toggle = document.createElement("button");
    function expand(open) {
      quote.textContent = open ? message : excerpt;
      toggle.textContent = open ? "Read less" : "Read more";
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", toggle.textContent + " from " + name);
    }
    expand(false);
    toggle.onclick = () => expand(toggle.getAttribute("aria-expanded") !== "true");
    card.querySelector(".review-bottom").append(toggle);
  }
  return card;
}

if (page === "home") {
  main.insertAdjacentHTML("beforeend", `<section class="reviews" aria-labelledby="review-title">
    <div class="review-heading"><h2 id="review-title">Top reviews</h2>
      <a href="https://www.google.com/maps?cid=17063265549728469840">See all on Google ↗</a>
    </div>
    <div class="review-grid"></div>
    <details><summary>More reviews (3)</summary><div class="review-grid"></div></details>
  </section>`);
  const [featured, remaining] = main.querySelectorAll(".review-grid");
  featured.append(...reviews.slice(0,8).map(reviewCard));
  remaining.append(...reviews.slice(8).map(reviewCard));
}
if (page === "home" || page === "contact") {
  const anchor = page === "home" ? main.querySelector(".reviews") : main;
  anchor.insertAdjacentHTML(page === "home" ? "beforebegin" : "beforeend", `<section class="reference">
    <div><h2>Share your inspiration</h2><p>Have a silhouette or embroidery detail in mind? Send a reference for your custom fitting.</p>
    <a href="https://share.google/vmjHpFqRdfkdK2S2G">View on Google Maps ↗</a>
    ${studioContacts}<div class="links"><a href="${chat}">WhatsApp</a>
    <a aria-label="Instagram" href="https://www.instagram.com/arunachalam_haute_couture/"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="2" y="2" width="20" height="20" rx="6"/><circle cx="12" cy="12" r="4.5"/><circle cx="18" cy="6" r="1" fill="currentColor"/></svg></a></div></div>
    <form id="reference-form" method="post" action="https://qtwjszcmlwbetgabxxnu.supabase.co/functions/v1/studio/references">
      <label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
      <label>Contact number<input name="phone" type="tel" required maxlength="24" autocomplete="tel"></label>
      <label>Design or service<input name="subject" maxlength="120" required></label>
      <label>Design notes (optional)<textarea name="notes" maxlength="550" rows="2"></textarea></label>
      <input type="file" hidden id="reference-file" accept="image/jpeg,image/png,image/webp">
      <div class="drop"><img hidden alt="Your reference preview">
        <button type="button" class="choose">Choose a reference image</button>
        <button type="button" class="remove" hidden>Remove</button>
        <small>Drop a JPEG, PNG or WebP here · Up to 8 MB</small>
      </div>
      <small>Submitting saves your image and contact details privately for the boutique. You can also continue to WhatsApp without an image.</small>
      <div class="actions"><button type="submit" class="cta">Submit reference</button>
      <button type="submit" class="cta" value="chat">Continue to WhatsApp</button></div>
      <div role="status"></div>
    </form></section>`);
  const form = document.querySelector("#reference-form");
  const subject = form.elements.subject;
  subject.defaultValue = (params.get("piece") || "Custom fitting").slice(0,120);
  const input = form.querySelector("#reference-file");
  const drop = form.querySelector(".drop");
  const choose = drop.querySelector(".choose");
  const remove = drop.querySelector(".remove");
  const preview = drop.querySelector("img");
  const feedback = form.querySelector("[role=status]");
  let file;
  let key;
  let busy = false;
  function resetImage() {
    if (preview.src) URL.revokeObjectURL(preview.src);
    preview.removeAttribute("src");
    preview.hidden = remove.hidden = true;
    choose.textContent = "Choose a reference image";
    feedback.textContent = "";
    file = key = null;
  }
  function select(files) {
    if (busy || !files.length) return;
    resetImage();
    const candidate = files[0];
    if (files.length !== 1 || !["image/jpeg","image/png","image/webp"].includes(candidate.type) ||
        !candidate.size || candidate.size > 8388608) {
      feedback.textContent = "Choose one JPEG, PNG or WebP image up to 8 MB.";
      return;
    }
    file = candidate;
    preview.src = URL.createObjectURL(file);
    preview.hidden = remove.hidden = false;
    choose.textContent = "Replace image";
  }
  preview.onerror = () => {
    resetImage();
    feedback.textContent = "This image could not be opened.";
  };
  choose.onclick = () => input.click();
  remove.onclick = resetImage;
  input.onchange = () => { select(input.files); input.value = ""; };
  drop.ondragover = event => event.preventDefault();
  drop.ondrop = event => { event.preventDefault(); select(event.dataTransfer.files); };
  form.oninput = () => { key = null; };
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const toChat = event.submitter?.value === "chat";
    const data = Object.fromEntries(new FormData(form));
    const digits = data.phone.replace(/[^0-9]/g, "");
    if (!data.name.trim() || !data.subject.trim() || !/^[+0-9 ()-]+$/.test(data.phone) ||
        digits.length < 7 || digits.length > 15) {
      feedback.textContent = "Enter your name, design and a valid contact number.";
      return;
    }
    const openChat = () => {
      const lines = ["Hello Arunachalam Haute Couture!", "Name: " + data.name.trim(),
        "Contact: " + data.phone.trim(), "Design: " + data.subject.trim(), form.elements.notes.value.trim()];
      if (file) lines.push("I submitted a reference image through your website.");
      location.assign(chat + "?text=" + encodeURIComponent(lines.filter(Boolean).join("\n")));
    };
    if (!file && toChat) return openChat();
    if (!file) {
      feedback.textContent = "Choose a reference image first.";
      choose.focus();
      return;
    }
    data.notes = [data.subject, data.notes].join("\n");
    key ||= crypto.randomUUID();
    const body = new Blob([JSON.stringify({...data,key}), "\n", file], {type:"application/octet-stream"});
    busy = true;
    for (const field of form.elements) field.disabled = true;
    feedback.textContent = "Saving your reference…";
    try {
      const response = await fetch(form.action, {method:"POST", body});
      const result = await response.json();
      if (response.ok) {
        if (toChat) openChat();
        form.reset();
        resetImage();
      }
      feedback.textContent = result.message;
    } catch {
      feedback.textContent = "Could not confirm your submission. Please try again.";
    } finally {
      busy = false;
      for (const field of form.elements) field.disabled = false;
    }
  };
}


if (page === "home") {
  const replay = document.createElement("button");
  replay.className = "replay";
  replay.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2 7M3 4v7h7"/></svg> Replay intro';
  replay.onclick = () => { window.scrollTo(0,0); location.reload(); };
  document.querySelector(".scene.gown").append(replay);
}
if ("IntersectionObserver" in window) {
  const entrance = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("arrived");
      entrance.unobserve(entry.target);
    }
  }, {rootMargin:"0px 0px -4% 0px"});
  document.querySelectorAll(".intro,.services article,.craft,.story > *,.reference > *,.review-grid figure,.scene.blouse .message > *").forEach(el => entrance.observe(el));
}

})().catch(()=>{document.querySelector("main").textContent="Unable to load the studio. Please refresh the page."});
