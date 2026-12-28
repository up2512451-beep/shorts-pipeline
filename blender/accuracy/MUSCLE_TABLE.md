# Muscle size and architecture table

`read` = parsed by script from the paper's full text or supplement (unmarked below). `fetched` = transcribed from the paper through a page reader. `quoted` = second hand. `derived` = arithmetic.

## Sources

- **ward2009** (fetched): 21 embalmed cadaver legs, 83±9 y, 9 M 12 F, 168 cm, 83 kg. https://pmc.ncbi.nlm.nih.gov/articles/PMC2650051/
- **charles_males** (read): 5 men in Charles 2019 (S1,S2,S3,S9,S10 tables, averaged here), 28 y, 84 kg, 183 cm, MRI + diffusion tensor. https://pmc.ncbi.nlm.nih.gov/articles/PMC6793854/
- **charles_all** (read): all 10 adults, 5 M 5 F, 27 y, 76 kg, Table 3. https://pmc.ncbi.nlm.nih.gov/articles/PMC6793854/
- **handsfield_f** (quoted): ONLY the 8 WOMEN of Handsfield 2014, quoted in PMC7707470 Table 2. https://pmc.ncbi.nlm.nih.gov/articles/PMC7707470/
- **handsfield_model** (derived): Handsfield 2014 mean volume shares (24 healthy young adults) scaled to a 75 kg, 170 cm man, back-calculated from Rajagopal 2016 Table II: volume = force x fibre length / 60 N/cm2. https://pmc.ncbi.nlm.nih.gov/articles/PMC5507211/
- **maden_ut** (read): 52 untrained men, 25 y, MRI (volume) and ultrasound (fascicle length, pennation). https://pmc.ncbi.nlm.nih.gov/articles/PMC7191505/
- **maden_ltt** (read): 16 men, 4±1 y heavy quadriceps training about 3x/week. https://pmc.ncbi.nlm.nih.gov/articles/PMC7191505/
- **frazer_rec** (read): 15 recreationally active adults (4 F), 176 cm, 76 kg, supplement S5.1. https://pmc.ncbi.nlm.nih.gov/articles/PMC12552802/
- **frazer_elite** (read): 15 elite sprinters/jumpers (3 F), 181 cm, 72 kg, supplement S5.1. https://pmc.ncbi.nlm.nih.gov/articles/PMC12552802/
- **sugisaki** (derived): 26 male sprinters, 20 y, 174 cm, 66 kg; per-athlete cm3/kg from S1 file x body mass, averaged. https://pmc.ncbi.nlm.nih.gov/articles/PMC8021153/
- **holzbaur2007** (fetched): 10 healthy adults, 5 M 5 F, 24-37 y, 158-188 cm, MRI; deltoid, triceps etc. are whole muscles. https://mobl.wordpress.ncsu.edu/files/2018/06/Holzbaur2007b.pdf
- **murray2000** (fetched): 10 unembalmed cadaver arms, 5 M 5 F. https://swap.stanford.edu/was/20151211033644mp_/http://nmbl.stanford.edu/publications/pdf/Murray2000.pdf
- **shoulder_model** (quoted): model parameters, no named experimental source on the page: treat as weak. https://pmc.ncbi.nlm.nih.gov/articles/PMC6856649/

Warning: the numbers 747, 699, 217 and 196 cm3 used in round 1 (glute max, vastus lateralis, rectus femoris, biceps femoris long head) are the averages of Handsfield's 8 women only, second hand. They were compared with a male mesh.
Warning: papers disagree on where vastus lateralis ends and intermedius begins: lateralis is 75% of the pair in Handsfield, 53% in Maden-Wilkinson, 53% in Charles. The mean (60%) is used.

## gluteus maximus

Target share of the leg set: 18.1%

- volume_cm3: 872.84 [handsfield_model, derived]; 747.3±92.7 [handsfield_f, quoted]; 518.18±153.6 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]; 921.63±111.4 [sugisaki, derived]
- pcsa_cm2: 33.4±8.8 [ward2009, fetched]
- fibre_length_mm: 156.9±25.7 [ward2009, fetched]
- pennation_deg: 21.9±26.2 [ward2009, fetched]
- muscle_length_mm: 269.5±64.2 [ward2009, fetched]

## gluteus medius

Target share of the leg set: 6.9%

- volume_cm3: 332.03 [handsfield_model, derived]; 286.1±25.2 [handsfield_f, quoted]; 259±72.8 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 33.8±14.4 [ward2009, fetched]
- fibre_length_mm: 73.3±15.7 [ward2009, fetched]
- pennation_deg: 20.5±17.3 [ward2009, fetched]
- muscle_length_mm: 199.9±28.6 [ward2009, fetched]

## rectus femoris

Target share of the leg set: 5.7%

- volume_cm3: 277.65 [handsfield_model, derived]; 216.5±28.5 [handsfield_f, quoted]; 298.6±45.2 [charles_males]; 240.2±46.7 [maden_ut]; 374.6±72 [maden_ltt]; 104.73±41 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 21.39±5.6 [charles_males]; 13.5±5 [ward2009, fetched]
- fibre_length_mm: 144±39.5 [charles_males]; 109±14.8 [maden_ut]; 121.6±17.8 [maden_ltt]; 75.9±12.8 [ward2009, fetched]
- pennation_deg: 9±1 [charles_males]; 13.5±2.5 [maden_ut]; 15.6±2.4 [maden_ltt]; 13.9±3.5 [ward2009, fetched]
- muscle_length_mm: 347.8±14.5 [charles_males]; 362.8±47.3 [ward2009, fetched]

## vastus lateralis

Target share of the leg set: 14.1%

- volume_cm3: 849.58 [handsfield_model, derived]; 699.1±102 [handsfield_f, quoted]; 706±145.4 [charles_males]; 609.8±98.4 [maden_ut]; 964.3±90.6 [maden_ltt]; 355.97±129.9 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 39.15±21 [charles_males]; 35.1±16.1 [ward2009, fetched]
- fibre_length_mm: 193.4±45.6 [charles_males]; 111.1±11.5 [maden_ut]; 125.7±16.8 [maden_ltt]; 99.4±17.6 [ward2009, fetched]
- pennation_deg: 16.4±6 [charles_males]; 15.9±2.6 [maden_ut]; 18.2±3.3 [maden_ltt]; 18.4±6.8 [ward2009, fetched]
- muscle_length_mm: 344±21.1 [charles_males]; 273.4±46.2 [ward2009, fetched]

## vastus medialis

Target share of the leg set: 9.2%

- volume_cm3: 444.26 [handsfield_model, derived]; 354.6±45.4 [handsfield_f, quoted]; 502.8±98.6 [charles_males]; 441.4±67.8 [maden_ut]; 691.2±87 [maden_ltt]; 226.7±89.8 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 33.64±13.5 [charles_males]; 20.6±7.2 [ward2009, fetched]
- fibre_length_mm: 156.2±48.1 [charles_males]; 104.6±16.4 [maden_ut]; 117.1±17.4 [maden_ltt]; 96.8±23 [ward2009, fetched]
- pennation_deg: 16.2±3.3 [charles_males]; 19.2±3.9 [maden_ut]; 20.8±3.4 [maden_ltt]; 29.6±6.9 [ward2009, fetched]
- muscle_length_mm: 345.2±66.9 [charles_males]; 439±98.5 [ward2009, fetched]

## vastus intermedius

Target share of the leg set: 9.3%

- volume_cm3: 280 [handsfield_model, derived]; 230.6±46.6 [handsfield_f, quoted]; 620.6±65.8 [charles_males]; 546.9±104 [maden_ut]; 846.4±124 [maden_ltt]; 162.78±69 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 35.44±9.5 [charles_males]; 16.7±6.9 [ward2009, fetched]
- fibre_length_mm: 179.2±43.1 [charles_males]; 100.9±8.1 [maden_ut]; 107.5±7.8 [maden_ltt]; 99.3±20.3 [ward2009, fetched]
- pennation_deg: 12.4±4.9 [charles_males]; 12.9±2.6 [maden_ut]; 14.5±2.2 [maden_ltt]; 4.5±4.5 [ward2009, fetched]
- muscle_length_mm: 366.4±34.3 [charles_males]; 412±81.7 [ward2009, fetched]

## biceps femoris long head

Target share of the leg set: 4.4%

- volume_cm3: 214.46 [handsfield_model, derived]; 195.6±36.9 [handsfield_f, quoted]; 235.8±51.7 [charles_males]; 221.5±55.58 [frazer_rec]; 282.8±46.93 [frazer_elite]; 107.39±45.9 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]; 224.72±39 [sugisaki, derived]
- pcsa_cm2: 12.64±6.5 [charles_males]; 11.3±4.8 [ward2009, fetched]
- fibre_length_mm: 190.2±36 [charles_males]; 97.6±26.2 [ward2009, fetched]
- pennation_deg: 13.2±6.4 [charles_males]; 11.6±5.5 [ward2009, fetched]
- muscle_length_mm: 266.8±24.5 [charles_males]; 347.3±36.5 [ward2009, fetched]

## biceps femoris short head

Target share of the leg set: 2.1%

- volume_cm3: 102.12 [handsfield_model, derived]; 78.3±20.8 [handsfield_f, quoted]; 104.4±27 [charles_males]; 113.67±33.3 [frazer_rec]; 171.28±44.69 [frazer_elite]; 56.63±21.4 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]; 92.37±23.3 [sugisaki, derived]
- pcsa_cm2: 10.25±1.8 [charles_males]; 5.1±1.7 [ward2009, fetched]
- fibre_length_mm: 109.6±30.2 [charles_males]; 110.3±20.6 [ward2009, fetched]
- pennation_deg: 10.4±1.1 [charles_males]; 12.3±3.6 [ward2009, fetched]
- muscle_length_mm: 297.6±39.4 [charles_males]; 223.9±25 [ward2009, fetched]

## semitendinosus

Target share of the leg set: 3.9%

- volume_cm3: 190.11 [handsfield_model, derived]; 146.4±26.6 [handsfield_f, quoted]; 231.8±40.4 [charles_males]; 217.38±57.59 [frazer_rec]; 349.04±85.41 [frazer_elite]; 94.41±35.8 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]; 269.56±60.8 [sugisaki, derived]
- pcsa_cm2: 14.13±4.3 [charles_males]; 4.8±2 [ward2009, fetched]
- fibre_length_mm: 173.6±51.5 [charles_males]; 193±41.2 [ward2009, fetched]
- pennation_deg: 8.8±3.3 [charles_males]; 12.9±4.9 [ward2009, fetched]
- muscle_length_mm: 337±15.9 [charles_males]; 296.7±38.6 [ward2009, fetched]

## semimembranosus

Target share of the leg set: 5.2%

- volume_cm3: 253.12 [handsfield_model, derived]; 218.8±34.3 [handsfield_f, quoted]; 276.8±50.1 [charles_males]; 265.53±66.15 [frazer_rec]; 318.83±69.9 [frazer_elite]; 127.18±54.5 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]; 263.58±42.4 [sugisaki, derived]
- pcsa_cm2: 16.48±4.6 [charles_males]; 18.4±7.5 [ward2009, fetched]
- fibre_length_mm: 172.2±51.8 [charles_males]; 69±18.3 [ward2009, fetched]
- pennation_deg: 12.8±4.2 [charles_males]; 15.1±3.4 [ward2009, fetched]
- muscle_length_mm: 294.8±22 [charles_males]; 293.4±34.2 [ward2009, fetched]

## gastrocnemius medial

Target share of the leg set: 5.5%

- volume_cm3: 264.86 [handsfield_model, derived]; 242.8±36.8 [handsfield_f, quoted]; 262.4±33.9 [charles_males]; 107.48±30.3 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 25.05±4.8 [charles_males]; 21.1±5.7 [ward2009, fetched]
- fibre_length_mm: 104±25.3 [charles_males]; 51±9.8 [ward2009, fetched]
- pennation_deg: 10.8±5.4 [charles_males]; 9.9±4.4 [ward2009, fetched]
- muscle_length_mm: 267.2±26.2 [charles_males]; 269.4±46.5 [ward2009, fetched]

## gastrocnemius lateral

Target share of the leg set: 3.2%

- volume_cm3: 154.88 [handsfield_model, derived]; 134.9±17.6 [handsfield_f, quoted]; 153.6±28.3 [charles_males]; 58.9±23.3 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 11.7±5.6 [charles_males]; 9.7±3.3 [ward2009, fetched]
- fibre_length_mm: 143.2±42.8 [charles_males]; 58.8±9.5 [ward2009, fetched]
- pennation_deg: 9.6±3.7 [charles_males]; 12±3.1 [ward2009, fetched]
- muscle_length_mm: 256±46.6 [charles_males]; 223.5±37 [ward2009, fetched]

## soleus

Target share of the leg set: 9.4%

- volume_cm3: 454.3 [handsfield_model, derived]; 409.8±70.4 [handsfield_f, quoted]; 554.4±74.5 [charles_males]; 261.17±93.3 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 39.96±10.4 [charles_males]; 51.8±14.9 [ward2009, fetched]
- fibre_length_mm: 144.2±44 [charles_males]; 44±9.9 [ward2009, fetched]
- pennation_deg: 11.8±1.8 [charles_males]; 28.3±10.1 [ward2009, fetched]
- muscle_length_mm: 368.6±15.6 [charles_males]; 405.4±83.2 [ward2009, fetched]

## tibialis anterior

Target share of the leg set: 2.9%

- volume_cm3: 139.06 [handsfield_model, derived]; 120.6±22.2 [handsfield_f, quoted]; 147±6.7 [charles_males]; 75.85±25.2 [ward2009, derived, mass / 1.056 g/cm3; old embalmed donors, too small for an athlete]
- pcsa_cm2: 9.43±1.1 [charles_males]; 10.9±3 [ward2009, fetched]
- fibre_length_mm: 156±14.4 [charles_males]; 68.3±7.9 [ward2009, fetched]
- pennation_deg: 7±2.9 [charles_males]; 9.6±3.1 [ward2009, fetched]
- muscle_length_mm: 332.6±40.6 [charles_males]; 259.8±32.5 [ward2009, fetched]

## deltoid

Target share of the arm set: 23.9%

- volume_cm3: 380.5±157.7 [holzbaur2007, fetched]
- pcsa_cm2: 25±8.7 [holzbaur2007, fetched]
- fibre_length_mm: 152.2 [holzbaur2007, derived, volume / PCSA]; 94 [shoulder_model, quoted, one of three parts]; 75 [shoulder_model, quoted, one of three parts]; 95 [shoulder_model, quoted, one of three parts]
- pennation_deg: 5 [shoulder_model, quoted]
- muscle_length_mm: 181±18 [holzbaur2007, fetched]

## pectoralis major

Target share of the arm set: 18.2%

- volume_cm3: 290±169 [holzbaur2007, fetched]
- pcsa_cm2: 15.9±8.3 [holzbaur2007, fetched]
- fibre_length_mm: 182.39 [holzbaur2007, derived, volume / PCSA]; 109 [shoulder_model, quoted, one of three parts]; 150 [shoulder_model, quoted, one of three parts]; 183 [shoulder_model, quoted, one of three parts]
- pennation_deg: 0 [shoulder_model, quoted]
- muscle_length_mm: 202±22 [holzbaur2007, fetched]

## latissimus dorsi

Target share of the arm set: 16.5%

- volume_cm3: 262.3±147.2 [holzbaur2007, fetched]
- pcsa_cm2: 13.9±6.5 [holzbaur2007, fetched]
- fibre_length_mm: 188.71 [holzbaur2007, derived, volume / PCSA]; 211 [shoulder_model, quoted, one of three parts]; 266 [shoulder_model, quoted, one of three parts]; 306 [shoulder_model, quoted, one of three parts]
- pennation_deg: 0 [shoulder_model, quoted]
- muscle_length_mm: 193±33 [holzbaur2007, fetched]

## biceps brachii

Target share of the arm set: 9.0%

- volume_cm3: 143.7±68.7 [holzbaur2007, fetched]
- pcsa_cm2: 8.2±3.4 [holzbaur2007, fetched]
- fibre_length_mm: 175.24 [holzbaur2007, derived, volume / PCSA]; 128±32 [murray2000, fetched, long head]; 145±32 [murray2000, fetched, short head]
- pennation_deg: 0 [murray2000, fetched, both heads]
- muscle_length_mm: 270±26 [holzbaur2007, fetched]

## triceps brachii

Target share of the arm set: 23.4%

- volume_cm3: 372.1±177.3 [holzbaur2007, fetched]
- pcsa_cm2: 40±15.4 [holzbaur2007, fetched]
- fibre_length_mm: 93.03 [holzbaur2007, derived, volume / PCSA]; 127±21 [murray2000, fetched, long head]; 93±28 [murray2000, fetched, lateral head]
- pennation_deg: 10±3 [murray2000, fetched, long head]; 8±2 [murray2000, fetched, lateral head]
- muscle_length_mm: 270±32 [holzbaur2007, fetched]

## brachialis

Target share of the arm set: 9.0%

- volume_cm3: 143.7±63.7 [holzbaur2007, fetched]
- pcsa_cm2: 14.4±5.9 [holzbaur2007, fetched]
- fibre_length_mm: 99.79 [holzbaur2007, derived, volume / PCSA]; 99±16 [murray2000, fetched]
- pennation_deg: 0 [murray2000, fetched]
- muscle_length_mm: 223±21 [holzbaur2007, fetched]
