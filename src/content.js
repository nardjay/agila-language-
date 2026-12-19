/* AGILA — content data (examples, lessons, challenges, keyword guide).
   Pure data so the app and the test suite can share one source of truth. */

const KEYWORD_GUIDE = [
  { words:['bilang','lagay'], meaning:'Gumawa ng variable para matandaan ang value. Mas madaling alias ang lagay.', example:'lagay pangalan = "Mia"' },
  { words:['kung'], meaning:'Suriin ang kondisyon. Gawin ang code sa loob kung totoo ito.', example:'lagay edad = 18; kung (edad >= 18) { sabihin("Adult") }' },
  { words:['kundi'], meaning:'Gawin ito kapag hindi pumasa ang kondisyon sa kung.', example:'lagay edad = 15; kung (edad >= 18) { sabihin("Adult") } kundi { sabihin("Bata") }' },
  { words:['habang'], meaning:'Ulitin ang code habang totoo pa ang kondisyon.', example:'lagay n = 1; habang (n <= 2) { sabihin(n); n = n + 1 }' },
  { words:['para'], meaning:'Ulitin ang code at baguhin ang bilang sa bawat ikot.', example:'para (bilang i = 1; i <= 3; i = i + 1) { sabihin(i) }' },
  { words:['bawat'], meaning:'Gawin ang code para sa bawat item sa listahan o text.', example:'bawat (bilang prutas sa ["mansanas", "saging"]) { sabihin(prutas) }' },
  { words:['sa'], meaning:'Ginagamit sa bawat para sabihin kung saan kukunin ang mga item.', example:'bawat (bilang item sa [1, 2, 3]) { sabihin(item) }' },
  { words:['gawin','gawain'], meaning:'Gumawa ng function—piraso ng code na puwede mong tawagin ulit. Mas madaling alias ang gawain.', example:'gawain doble(n) { ibalik n * 2 } sabihin(doble(3))' },
  { words:['ibalik','balik'], meaning:'Ibigay ang sagot palabas ng function. Mas maikling alias ang balik.', example:'gawin sagot() { ibalik 42 } sabihin(sagot())' },
  { words:['tigil','hinto'], meaning:'Itigil ang loop o ang kasalukuyang pili/kaso. Mas madaling alias ang hinto.', example:'para (bilang i = 1; i <= 3; i = i + 1) { hinto }' },
  { words:['ituloy','tuloy'], meaning:'Laktawan ang natitirang code sa ikot na ito at dumiretso sa susunod na ikot.', example:'para (bilang i = 1; i <= 3; i = i + 1) { kung (i == 2) { tuloy } sabihin(i) }' },
  { words:['totoo','oo'], meaning:'Value na nagsasabing oo o true. Ang oo ay mas maikling alias.', example:'lagay bukas = oo; sabihin(bukas)' },
  { words:['mali'], meaning:'Value na nagsasabing hindi o false.', example:'lagay taposNa = mali; sabihin(taposNa)' },
  { words:['wala'], meaning:'Walang value o walang laman na sagot.', example:'lagay sagot = wala; sabihin(sagot)' },
  { words:['at','&&'], meaning:'Parehong kondisyon ay kailangang totoo.', example:'lagay edad = 20; lagay mayTicket = totoo; kung (mayTicket at edad >= 18) { sabihin("Pasok") }' },
  { words:['o','||'], meaning:'Kahit isa sa mga kondisyon ay totoo, puwede na.', example:'lagay ulan = mali; lagay bagyo = totoo; kung (ulan o bagyo) { sabihin("Manatili sa bahay") }' },
  { words:['hindi','!'], meaning:'Baligtarin ang sagot: totoo ay magiging mali, at mali ay magiging totoo.', example:'lagay handa = mali; kung (hindi handa) { sabihin("Maghanda muna") }' },
  { words:['pili','pumili'], meaning:'Pumili ng gagawin batay sa value. Mas madaling basahin ang alias na pumili.', example:'pumili (1) { kapag 1: sabihin("Lunes"); tigil; iba: sabihin("Ibang araw") }' },
  { words:['kaso','kapag'], meaning:'Isang pagpipilian sa loob ng pili. Mas madaling basahin ang alias na kapag.', example:'pumili (1) { kapag 1: sabihin("Lunes"); tigil; iba: sabihin("Ibang araw") }' },
  { words:['iba'], meaning:'Gawin ito kung walang kaso na tumugma.', example:'pumili (9) { kaso 1: sabihin("Lunes"); tigil; iba: sabihin("Ibang araw") }' },
  { words:['subukan'], meaning:'Patakbuhin ang code na maaaring magkamali. Kapag may error, puwede itong sagutin ng hawakan.', example:'subukan { sablay "Oops" } salo (err) { sabihin(err) }' },
  { words:['hawakan','salo'], meaning:'Patakbuhin ito kapag may error sa loob ng subukan. Salo ang mas madaling alias.', example:'subukan { sablay "Oops" } salo (err) { sabihin(err) }' },
  { words:['itapon','sablay'], meaning:'Gumawa ng error para mapunta sa hawakan. Sablay ang mas pang-araw-araw na alias.', example:'subukan { sablay "May mali!" } salo (err) { sabihin(err) }' },
  { words:['paulit','ulit'], meaning:'Ulitin ang isang block nang ilang beses. Ulit ang mas maikling alias.', example:'ulit (2) { sabihin("Hi") }' },
  { words:['klase'], meaning:'Gumawa ng hulmahan para gumawa ng magkakaparehong object na may sariling detalye.', example:'klase Hayop { gawin ingay() { ibalik "..." } } lagay h = Hayop(); sabihin(h.ingay())' },
  { words:['mana','mula'], meaning:'Sa klase, sabihin kung anong parent class ang mamanahan. Mas madaling alias ang mula.', example:'klase Hayop { gawin ingay() { ibalik "..." } } klase Aso mula Hayop { gawin ingay() { ibalik "Aw-aw!" } } lagay a = Aso(); sabihin(a.ingay())' },
  { words:['bagong'], meaning:'Ang constructor ng klase: tumatakbo ito sa tuwing gumagawa ka ng object gamit ang pangalan ng klase.', example:'klase Tao { gawin bagong(pangalan) { sarili.pangalan = pangalan } } lagay t = Tao("Mia"); sabihin(t.pangalan)' },
  { words:['sarili'], meaning:'Ang object mismo habang nasa loob ng method (parang this sa ibang wika). Dito nakalagay ang sariling detalye ng object.', example:'klase Tao { gawin bagong(n) { sarili.n = n } gawin kumusta() { ibalik "Kumusta, " + sarili.n } } sabihin(Tao("Mia").kumusta())' },
  { words:['magulang'], meaning:'Sa loob ng anak na klase, tawagin ang constructor o method ng parent gamit ang magulang.bagong(...) o magulang.<method>(...).', example:'klase Tao { gawin bagong(n) { sarili.n = n } } klase Guro mana Tao { gawin bagong(n) { magulang.bagong(n) } } sabihin(Guro("Mia").n)' },
  { words:['angkat'], meaning:'I-load ang module: ang mga kasama na (math, random, time, string, list) o ang .agila file sa project. Ang landas na walang / sa unahan ay hinahanap muna sa folder ng kasalukuyang file.', example:'lagay math = angkat("math")\nsabihin(math.pi)\nsabihin(math.ugat(144))' },
];

const EXAMPLES = [
  { id:'kumusta', level:'beginner', title:'Kumusta, Mundo', desc:'Ipakita ang unang mensahe mo.', diff:'easy',
    code:`sabihin("Kumusta, Mundo!")
sabihin("Handa na akong matuto ng code.")` },
  { id:'variables', level:'beginner', title:'Presyo at Bilang', desc:'Variables at simpleng math.', diff:'easy',
    code:`bilang presyo = 12
bilang dami = 3
bilang total = presyo * dami

sabihin("Presyo bawat isa: " + presyo)
sabihin("Kabuuan: " + total)` },
  { id:'powers', level:'beginner', title:'Power at Math Order', desc:'Gumamit ng ** para sa exponent.', diff:'easy',
    code:`sabihin(2 ** 3)
sabihin(2 ** 3 ** 2)
sabihin(-2 ** 2)` },
  { id:'grade', level:'beginner', title:'Pasado o Bagsak', desc:'Gumamit ng kung at kundi.', diff:'easy',
    code:`bilang puntos = 86

kung (puntos >= 75) {
  sabihin("Pasado ka!")
} kundi {
  sabihin("Subukan ulit sa susunod.")
}` },
  { id:'shopping', level:'beginner', title:'Listahan ng Bibilhin', desc:'Gumawa at magdagdag sa listahan.', diff:'easy',
    code:`bilang bibilhin = ["bigas", "itlog"]
idagdag(bibilhin, "mangga")

bawat (bilang item sa bibilhin) {
  sabihin("Bibili ng: " + item)
}` },
  { id:'fstring', level:'beginner', title:'F-Strings', desc:'Ilagay ang value sa loob ng text.', diff:'easy',
    code:`bilang pangalan = "Juan"
bilang edad = 25
sabihin(f"Kumusta, {pangalan}! Edad mo ay {edad}.")
sabihin(f"Sa 5 taon, {edad + 5} ka na.")` },
  { id:'greet-function', level:'beginner', title:'Unang Gawain', desc:'Gumawa ng function na may pangalan.', diff:'easy',
    code:`gawin kumusta(pangalan) {
  ibalik "Kumusta, " + pangalan + "!"
}

sabihin(kumusta("Mia"))` },
  { id:'countdown', level:'beginner', title:'Countdown', desc:'Ulitin gamit ang habang loop.', diff:'easy',
    code:`bilang bilangPababa = 5
habang (bilangPababa > 0) {
  sabihin(bilangPababa)
  bilangPababa = bilangPababa - 1
}
sabihin("Tapos na!")` },
  { id:'calculator', level:'beginner', title:'Calculator', desc:'Kumuha ng input at mag-compute.', diff:'easy',
    code:`sabihin("=== CALCULATOR ===")
bilang a = numero(tanong("Unang numero: "))
bilang op = tanong("Operator (+ - * /): ")
bilang b = numero(tanong("Pangalawang numero: "))

kung (op == "+") { sabihin(a + b) }
kundi kung (op == "-") { sabihin(a - b) }
kundi kung (op == "*") { sabihin(a * b) }
kundi kung (op == "/") {
  kung (b == 0) { sabihin("Hindi puwedeng mag-divide sa zero!") }
  kundi { sabihin(bilog(a / b, 4)) }
}
kundi { sabihin("Hindi kilalang operator.") }` },

  { id:'fizzbuzz', level:'intermediate', title:'FizzBuzz', desc:'Conditions sa loob ng loop.', diff:'mid',
    code:`para (bilang i = 1; i <= 20; i = i + 1) {
  kung (i % 15 == 0) { sabihin("FizzBuzz") }
  kundi kung (i % 3 == 0) { sabihin("Fizz") }
  kundi kung (i % 5 == 0) { sabihin("Buzz") }
  kundi { sabihin(i) }
}` },
  { id:'hula', level:'intermediate', title:'Hulaan ang Numero', desc:'Random number, input, at habang loop.', diff:'mid',
    code:`bilang sagot = sapalaran(1, 100)
bilang subok = 0
habang (totoo) {
  bilang hula = numero(tanong("Hula mo: "))
  subok = subok + 1
  kung (hula == sagot) {
    sabihin("Tama! Nakuha mo sa " + subok + " na subok!")
    tigil
  } kundi kung (hula < sagot) { sabihin("Mababa pa!") }
  kundi { sabihin("Mataas pa!") }
}` },
  { id:'list-stats', level:'intermediate', title:'Stats ng Scores', desc:'Kabuuan, average, pinakamataas, pinakamababa.', diff:'mid',
    code:`bilang scores = [82, 95, 74, 88, 91]

sabihin("Scores: " + scores)
sabihin("Kabuuan: " + kabuuan(scores))
sabihin("Average: " + gitnang(scores))
sabihin("Pinakamataas: " + pinakamalaki(scores))
sabihin("Pinakamababa: " + pinakamaliit(scores))` },
  { id:'text-tools', level:'intermediate', title:'Text Tools', desc:'Hatiin, hanapin, at baguhin ang text.', diff:'mid',
    code:`bilang pangungusap = "Mahal ko ang Filipino"
bilang mgaSalita = hati(pangungusap, " ")

sabihin("Mga salita: " + mgaSalita)
sabihin("Malaking letra: " + itaas(pangungusap))
sabihin("May Filipino ba? " + taglay(pangungusap, "Filipino"))
sabihin("Bilang ng a: " + bilangin(pangungusap, "a"))` },
  { id:'switch-menu', level:'intermediate', title:'Pili ng Araw', desc:'Pumili ng case gamit ang pili/kaso/iba.', diff:'mid',
    code:`bilang araw = 2
pili (araw) {
  kaso 1:
    sabihin("Lunes")
    tigil
  kaso 2:
    sabihin("Martes")
    tigil
  kaso 3:
    sabihin("Miyerkules")
    tigil
  iba:
    sabihin("Ibang araw")
}` },
  { id:'logic-symbols', level:'intermediate', title:'Logical Operators', desc:'Puwede ang at/o o ang &&/||.', diff:'mid',
    code:`bilang edad = 24
bilang mayTicket = totoo

kung (edad >= 18 && mayTicket) {
  sabihin("Puwedeng pumasok.")
}

kung (edad < 18 || hindi mayTicket) {
  sabihin("Kailangan ng kasama o ticket.")
} kundi {
  sabihin("Ayos ang requirements.")
}` },
  { id:'modules', level:'intermediate', title:'Modules at Imports', desc:'Gamitin ang built-in at helper module.', diff:'mid',
    code:`bilang math = angkat("math")
sabihin("Pi: " + math.pi)
sabihin("Square root ng 144: " + math.ugat(144))

bilang helper = angkat("/lib/helper.agila")
sabihin(helper.doble(21))
sabihin(helper.kumusta("Maria"))` },
  { id:'higher', level:'intermediate', title:'Map, Filter, Reduce', desc:'mapa, sala, at bawasan sa listahan.', diff:'mid',
    code:`bilang numero = [1, 2, 3, 4, 5, 6]
bilang doble = mapa(numero, gawin(n) { ibalik n * 2 })
sabihin("Doble: " + doble)

bilang even = sala(numero, gawin(n) { ibalik n % 2 == 0 })
sabihin("Even: " + even)

bilang total = bawasan(numero, gawin(acc, n) { ibalik acc + n }, 0)
sabihin("Total: " + total)` },
  { id:'trycatch', level:'intermediate', title:'Subukan at Hawakan', desc:'Hawakan ang error sa halip na huminto.', diff:'mid',
    code:`gawin safe_divide(a, b) {
  subukan {
    kung (b == 0) { itapon "Hindi puwedeng mag-divide sa zero!" }
    ibalik a / b
  } hawakan (err) {
    sabihin("Nahuli: " + err)
    ibalik wala
  }
}
sabihin(safe_divide(10, 2))
sabihin(safe_divide(10, 0))` },
  { id:'prime', level:'intermediate', title:'Prime Checker', desc:'Suriin kung prime ang numero.', diff:'mid',
    code:`gawin prime_ba(n) {
  kung (n < 2) { ibalik mali }
  kung (n == 2) { ibalik totoo }
  kung (n % 2 == 0) { ibalik mali }
  bilang i = 3
  habang (i * i <= n) {
    kung (n % i == 0) { ibalik mali }
    i = i + 2
  }
  ibalik totoo
}

para (bilang i = 1; i <= 30; i = i + 1) {
  kung (prime_ba(i)) { isulat(i + " ") }
}
sabihin("")` },
  { id:'palindromo', level:'intermediate', title:'Palindromo', desc:'Tingnan kung pareho basahin pabalik.', diff:'mid',
    code:`gawin palindromo(s) {
  bilang maliit = ibaba(s)
  ibalik maliit == baligtad(maliit)
}

bawat (bilang salita sa ["aba", "radar", "kumusta", "level"]) {
  kung (palindromo(salita)) { sabihin(salita + " — oo") }
  kundi { sabihin(salita + " — hindi") }
}` },

  { id:'fibonacci', level:'advanced', title:'Fibonacci Recursion', desc:'Tawagin ang function mula sa sarili nito.', diff:'hard',
    code:`gawin fibonacci(n) {
  kung (n <= 1) { ibalik n }
  ibalik fibonacci(n - 1) + fibonacci(n - 2)
}

para (bilang i = 0; i < 12; i = i + 1) {
  isulat(fibonacci(i) + " ")
}
sabihin("")` },
  { id:'bank', level:'advanced', title:'Simpleng Bangko', desc:'Gumawa ng class na may balance at methods.', diff:'hard',
    code:`klase Account {
  gawin bagong(pangalan, balanse) {
    sarili.pangalan = pangalan
    sarili.balanse = balanse
  }
  gawin deposit(halaga) {
    sarili.balanse = sarili.balanse + halaga
    sabihin("Deposit: " + halaga + ". Balance: " + sarili.balanse)
  }
  gawin withdraw(halaga) {
    kung (halaga > sarili.balanse) {
      sabihin("Kulang ang balance!")
      ibalik
    }
    sarili.balanse = sarili.balanse - halaga
    sabihin("Withdraw: " + halaga + ". Balance: " + sarili.balanse)
  }
}

bilang account = Account("Juan", 1000)
account.deposit(500)
account.withdraw(200)
account.withdraw(5000)` },
  { id:'closure-counter', level:'advanced', title:'Counter na may Closure', desc:'Panatilihin ang value sa loob ng function.', diff:'hard',
    code:`gawin gumawa_counter(simula) {
  bilang count = simula
  ibalik gawin() {
    count = count + 1
    ibalik count
  }
}

bilang next = gumawa_counter(0)
sabihin(next())
sabihin(next())
sabihin(next())` },
  { id:'inheritance', level:'advanced', title:'Inheritance at Override', desc:'Gumamit ng inherited method at palitan ang isa.', diff:'hard',
    code:`klase Hayop {
  gawin bagong(pangalan) { sarili.pangalan = pangalan }
  gawin uri() { ibalik "hayop" }
  gawin ingay() { ibalik "..." }
}

klase Aso mana Hayop {
  gawin ingay() { ibalik "Aw-aw!" }
}

bilang alaga = Aso("Bantay")
sabihin(alaga.pangalan)
sabihin(alaga.uri())
sabihin(alaga.ingay())` },
];

const EXAMPLE_LEVELS = [
  { id:'beginner', title:'Level 1 — Beginner', desc:'Unang hakbang: output, variables, conditions, at loops.' },
  { id:'intermediate', title:'Level 2 — Intermediate', desc:'Practice sa lists, functions, modules, at mas mahahabang logic.' },
  { id:'advanced', title:'Level 3 — Advanced', desc:'Recursion, closures, classes, at inheritance.' },
];

const LESSONS = [
  { id:'lesson-output', level:'Beginner', title:'1. Ipakita ang unang text', goal:'Gamitin ang sabihin() para magpakita ng mensahe sa terminal.', hint:'Ilagay ang text sa loob ng panipi at tawagin ito gamit ang sabihin().', code:`// Ipakita ang: Kumusta, AGILA!
sabihin("Kumusta, AGILA!")` },
  { id:'lesson-variables', level:'Beginner', title:'2. Gumamit ng variables', goal:'Mag-save ng pangalan at gumawa ng greeting.', hint:'Gumawa ng variable gamit ang bilang, pagkatapos gamitin ito sa sabihin(). Tandaan: kahit "bilang" ang pangalan, puwede itong magtabi ng text, numero, o listahan — hindi lang numero.', code:`// Ipakita ang: Kumusta, Mia!
bilang pangalan = "Mia"
sabihin("Kumusta, " + pangalan + "!")` },
  { id:'lesson-decisions', level:'Beginner', title:'3. Gumawa ng desisyon', goal:'Ipakita ang tamang mensahe depende sa puntos.', hint:'Gamitin ang kung at kundi.', code:`// Ipakita ang: Pasado
bilang puntos = 82
kung (puntos >= 75) {
  sabihin("Pasado")
} kundi {
  sabihin("Subukan ulit")
}` },
  { id:'lesson-loops', level:'Beginner', title:'4. Mag-ulit gamit ang loop', goal:'Ipakita ang mga numero mula 1 hanggang 5.', hint:'Gamitin ang bawat kasama ng saklaw(1, 5).', code:`// Ipakita ang: 1 hanggang 5, tig-isa bawat linya
bawat (bilang i sa saklaw(1, 5)) {
  sabihin(i)
}` },
  { id:'lesson-functions', level:'Intermediate', title:'5. Gumawa ng function', goal:'Gumawa ng gawain na nagdodoble ng numero.', hint:'Ibalik ang n * 2, saka tawagin ang function.', code:`// Ipakita ang: 12
gawin doble(n) {
  ibalik n * 2
}
sabihin(doble(6))` },
  { id:'lesson-lists', level:'Intermediate', title:'6. Iproseso ang listahan', goal:'Kunin ang kabuuan ng scores.', hint:'Subukan ang kabuuan(scores) o bawat loop.', code:`// Ipakita ang: Kabuuan: 60
bilang scores = [10, 20, 30]
sabihin("Kabuuan: " + kabuuan(scores))` },
];

const CHALLENGES = [
  { id:'challenge-hello', level:'Beginner', title:'1. Ipakita ang text', task:'Gamitin ang sabihin() para ipakita sa terminal ang eksaktong text na Hello, AGILA!', hint:'Isulat: sabihin("Hello, AGILA!")', starter:`// Gamitin ang sabihin() para ipakita ang Hello, AGILA!\n`, expected:'Hello, AGILA!\n' },
  { id:'challenge-sum', level:'Beginner', title:'2. Idagdag ang dalawang numero', task:'May dalawang numero: 7 at 8. Gamitin ang sabihin() para ipakita ang sagot na 15 sa terminal.', hint:'Idagdag ang dalawang variable, tapos sabihin(una + pangalawa).', starter:`bilang una = 7\nbilang pangalawa = 8\n// Ipakita ang kabuuan gamit ang sabihin()\n`, expected:'15\n' },
  { id:'challenge-if', level:'Beginner', title:'3. Alamin kung pasado', task:'Ang puntos ay 82. Ipakita ang salitang Pasado kapag 75 o mas mataas ang puntos.', hint:'Gamitin ang kung (puntos >= 75) at sabihin("Pasado").', starter:`bilang puntos = 82\n// Idagdag ang kung/kundi rito\n`, expected:'Pasado\n' },
  { id:'challenge-loop', level:'Beginner', title:'4. Bilang hanggang lima', task:'Gamitin ang loop para ipakita sa terminal ang 1, 2, 3, 4, at 5. Dapat magkakahiwalay ang mga linya.', hint:'Gamitin ang bawat loop na may saklaw: bawat (bilang i sa saklaw(1, 5)) { sabihin(i) }. Ang saklaw(1, 5) ay nagbibigay ng 1, 2, 3, 4, 5.', starter:`// Gumawa ng bawat loop at sabihin(i)\n`, expected:'1\n2\n3\n4\n5\n' },
  { id:'challenge-list', level:'Intermediate', title:'5. Kunin ang total ng listahan', task:'Ang listahan ay [3, 4, 5]. Ipakita sa terminal ang kabuuan nito: 12.', hint:'Gamitin ang kabuuan(listahan), tapos ipakita ito gamit ang sabihin().', starter:`bilang listahan = [3, 4, 5]\n// Ipakita ang total gamit ang sabihin()\n`, expected:'12\n' },
  { id:'challenge-function', level:'Intermediate', title:'6. I-doble ang numero', task:'Gumawa ng gawain na tinatawag na doble. Kapag tinawag na doble(9), dapat 18 ang lumabas sa terminal.', hint:'Sa loob ng gawain, ibalik ang n * 2. Pagkatapos, sabihin(doble(9)).', starter:`gawin doble(n) {\n  // Ibalik ang doble ng n\n}\n// Gamitin ang sabihin(doble(9))\n`, expected:'18\n' },
  { id:'challenge-filter', level:'Intermediate', title:'7. Piliin ang even numbers', task:'Mula sa [1, 2, 3, 4, 5, 6], piliin ang mga numerong nahahati sa 2. Ipakita ang listahan: [2, 4, 6].', hint:'Gamitin ang sala(...) para pumili, tapos sabihin(result) para ipakita ang listahan.', starter:`bilang numero = [1, 2, 3, 4, 5, 6]\n// Piliin ang even numbers at sabihin() ang resulta\n`, expected:'[2, 4, 6]\n' },
  { id:'challenge-power', level:'Advanced', title:'8. Gumamit ng power', task:'Kunin ang 2 sa power na 5. Dapat 32 ang lumabas sa terminal.', hint:'Gamitin ang sabihin(2 ** 5). Ang ** ay nangangahulugang power.', starter:`// Ipakita ang 2 ** 5 gamit ang sabihin()\n`, expected:'32\n' },
];

if (typeof module === 'object' && module.exports){
  module.exports = { KEYWORD_GUIDE, EXAMPLES, EXAMPLE_LEVELS, LESSONS, CHALLENGES };
}
