(() => {
  "use strict";

  const {merchant: MERCHANT_NAME = "no-merchant"} = window.CARACAL_TEAM || {};
  let {leader: LEADER_NAME = "no-leader", members: MEMBER_NAMES = [], classes: MEMBER_CLASSES = {}} = window.CARACAL_TEAM || {};

  /**
   * The server always names a leader. A page without one was opened before an update or lost its team file while loading,
   * and its windows would show defaults in place of the saved settings: load it again, once a minute at most.
   */
  function reloadOutdatedPage() {
    if (window.CARACAL_TEAM?.leader) return false;
    try {
      if (Date.now() - Number(window.sessionStorage.getItem("caracal-outdated-reload")) < 60000) return false;
      window.sessionStorage.setItem("caracal-outdated-reload", String(Date.now()));
      window.location.reload();
      return true;
    } catch (_) { return false; }
  }
  if (reloadOutdatedPage()) return;

  const WINDOW_ID = "pi-script-dashboard-window";
  const WINDOW_CLASS = WINDOW_ID;
  const STORAGE_ENDPOINT = "/pi-storage/state";
  const SYNC_ENDPOINT = "/pi-storage/sync";
  const CLEAR_STORAGE_ENDPOINT = "/pi-storage/clear-all";
  const GAME_DATA_ENDPOINT = "/pi-game-data/trio";
  const CATALOG_ACQUISITION_DATA = {
  version: 17397,
  craft: {
    "djinncrown": {"items":[[80,"rimeglass"],[8,"lspores"],[2,"essenceoffrost"],[1,"helmet",0]],"cost":400000},
    "covemantle": {"items":[[120,"rimeglass"],[12,"spidersilk"],[4,"feather1"],[1,"cape",0]],"cost":400000},
    "stillwaterlens": {"items":[[240,"rimeglass"],[6,"gemfragment"],[8,"seashell"],[1,"orbofint",0]],"cost":800000},
    "sixcake": {"items":[[1,"slice_strawberry"],[1,"slice_citrus"],[1,"slice_honey"],[1,"slice_mint"],[1,"slice_blueberry"],[1,"slice_nightberry"]],"cost":100000,"quest":"anniversary_baker"},
    "candleward": {"items":[[1,"sixcake"],[1,"shield",0],[3,"bronzeingot"],[40,"leather"]],"cost":2000000,"quest":"anniversary_baker"},
    "guestbook": {"items":[[1,"sixcake"],[1,"wbook0",0],[1,"ink"],[2,"voidthread"],[30,"drapes"]],"cost":2000000,"quest":"anniversary_baker"},
    "paradequiver": {"items":[[1,"sixcake"],[1,"quiver",0],[6,"stormfeather"],[40,"leather"]],"cost":2000000,"quest":"anniversary_baker"},
    "homecominghelm": {"items":[[1,"sixcake"],[1,"helmet1",0],[2,"bronzeingot"],[20,"drapes"]],"cost":2000000,"quest":"anniversary_baker"},
    "homecomingcoat": {"items":[[1,"sixcake"],[1,"coat1",0],[3,"bronzeingot"],[60,"drapes"]],"cost":2000000,"quest":"anniversary_baker"},
    "homecomingcape": {"items":[[1,"sixcake"],[1,"cape",0],[4,"voidthread"],[80,"drapes"]],"cost":2000000,"quest":"anniversary_baker"},
    "reunionbow": {"items":[[2,"sixcake"],[1,"t2bow",0],[20,"stormfeather"],[4,"essenceofether"]],"cost":4000000,"quest":"anniversary_baker"},
    "keepsakependant": {"items":[[1,"sixcake"],[1,"hpamulet",0],[1,"bronzeingot"],[20,"drapes"]],"cost":1000000,"quest":"anniversary_baker"},
    "makeawishjar": {"items":[[1,"sixcake"]],"cost":250000,"quest":"anniversary_baker","output":{"name":"cxjar","data":"makeawish"}},
    "basketofeggs": {"items":[[1,"egg0"],[1,"egg1"],[1,"egg2"],[1,"egg3"],[1,"egg4"],[1,"egg5"],[1,"egg6"],[1,"egg7"],[1,"egg8"]],"cost":100},
    "xbox": {"items":[[1,"x0"],[1,"x1"],[1,"x2"],[1,"x3"],[1,"x4"],[1,"x5"],[1,"x6"],[1,"x7"],[1,"x8"]],"cost":1200},
    "carrotsword": {"items":[[1,"blade"],[1,"carrot"]],"cost":500},
    "wblade": {"items":[[1,"stick",9],[1,"blade",9],[800,"essenceoffrost"]],"cost":24000000},
    "rod": {"items":[[1,"staff"],[1,"spidersilk"]],"cost":100},
    "pickaxe": {"items":[[1,"staff"],[1,"spidersilk"],[1,"blade"]],"cost":100},
    "stealthcape": {"items":[[1,"bcape",7],[5,"shadowstone"],[200,"essenceofnature"],[1000,"cscale"]],"cost":2000000},
    "cake": {"items":[[10,"whiteegg"]],"cost":5},
    "bfangamulet": {"items":[[1,"bfang"],[5000,"bwing"]],"cost":4000000},
    "wingedboots": {"items":[[1,"shoes"],[20,"feather0"]],"cost":120000},
    "fierygloves": {"items":[[1,"gloves"],[20,"feather0"],[2,"essenceoffire"]],"cost":120000},
    "fclaw": {"items":[[1,"claw"],[2,"essenceoffrost"]],"cost":20000},
    "fsword": {"items":[[1,"blade"],[2,"essenceoffrost"]],"cost":20000},
    "froststaff": {"items":[[1,"staff"],[2,"essenceoffrost"]],"cost":20000},
    "snowflakes": {"items":[[1,"throwingstars"],[1,"essenceoffrost"]],"cost":20000},
    "frostbow": {"items":[[1,"bow"],[3,"essenceoffrost"]],"cost":40000},
    "firebow": {"items":[[1,"bow"],[1,"essenceoffire"]],"cost":20000},
    "fireblade": {"items":[[1,"blade"],[1,"essenceoffire"]],"cost":20000},
    "firestaff": {"items":[[1,"staff"],[1,"essenceoffire"]],"cost":20000},
    "firestars": {"items":[[1,"throwingstars"],[1,"essenceoffire"]],"cost":180000},
    "heartwood": {"items":[[1,"woodensword",8],[1,"nheart"]],"cost":120000000},
    "offeringx": {"items":[[10,"offering"],[1200,"essenceofnature"],[200,"essenceoflife"],[1,"essenceofgreed"]],"cost":32000000},
    "computer": {"items":[[1,"networkcard"],[8,"qubics"],[1,"platinumnugget"],[12,"goldnugget"],[100,"electronics"]],"cost":120000000},
    "supercomputer": {"items":[[1,"computer"],[1,"tracker"],[3,"qubics"],[2000,"electronics"]],"cost":4800000000},
    "dartgun": {"items":[[1,"blade",9],[12,"qubics"],[4,"platinumnugget"],[20,"goldnugget"]],"cost":32000000},
    "bronzeingot": {"items":[[16,"bronzenugget"]],"cost":360000},
    "goldingot": {"items":[[12,"goldnugget"]],"cost":3600000},
    "platinumingot": {"items":[[8,"platinumnugget"]],"cost":36000000},
    "candycanesword": {"items":[[1,"blade",7],[1,"candycane"]],"cost":480000},
    "merry": {"items":[[1,"bow"],[1,"candycane"],[1,"mistletoe"]],"cost":480000},
    "harpybow": {"items":[[1,"t2bow"],[100,"feather1"]],"cost":1640000},
    "gstaff": {"items":[[1,"staff",8],[1,"essenceofgreed"]],"cost":180000},
    "pouchbow": {"items":[[1,"bow"],[1,"smoke"]],"cost":180000},
    "ornamentstaff": {"items":[[1,"staff"],[1,"ornament"],[20,"confetti"]],"cost":120000},
    "charmer": {"items":[[1,"goldnugget"],[20,"gem1"],[1,"emptyheart"]],"cost":80000},
    "ctristone": {"items":[[1,"strring"],[1,"intring"],[1,"dexring"],[10,"vitscroll"]],"cost":20000},
    "cclaw": {"items":[[1,"claw"],[1,"crabclaw"]],"cost":24000},
    "slimestaff": {"items":[[1,"staff"],[10,"gslime"]],"cost":24000},
    "mushroomstaff": {"items":[[1,"staff"],[2,"smush"]],"cost":24000},
    "wcap": {"items":[[50,"beewings"],[3,"gslime"]],"cost":0,"quest":"mcollector"},
    "wgloves": {"items":[[60,"beewings"],[20,"spores"]],"cost":0,"quest":"mcollector"},
    "vowkeepergloves": {"items":[[60,"beewings"],[30,"spores"],[2,"crabclaw"]],"cost":0,"quest":"mcollector"},
    "wbreeches": {"items":[[10,"crabclaw"],[100,"spores"]],"cost":0,"quest":"mcollector"},
    "wattire": {"items":[[100,"gslime"],[200,"crabclaw"]],"cost":0,"quest":"mcollector"},
    "wshoes": {"items":[[5,"frogt"],[500,"beewings"],[100,"crabclaw"]],"cost":0,"quest":"mcollector"},
    "quiver": {"items":[[1,"ascale"],[200,"beewings"]],"cost":0,"quest":"mcollector"},
    "orbg": {"items":[[1,"ascale"],[1,"pleather"],[1,"cscale"],[1,"bfur"]],"cost":0,"quest":"mcollector"},
    "orba": {"items":[[1,"orboffire"],[1,"orboffrost"],[1,"orbofplague"],[1,"orbofresolve"]],"cost":0,"quest":"mcollector"},
    "armorring": {"items":[[1,"snakefang"],[1,"lotusf"],[1,"vitring",2]],"cost":0,"quest":"mcollector"},
    "resistancering": {"items":[[1,"ink"],[5,"ascale"],[1,"vitring",2]],"cost":0,"quest":"mcollector"},
    "lbelt": {"items":[[100,"bfur"],[1,"hpbelt",2]],"cost":0,"quest":"mcollector"},
    "stinger": {"items":[[12,"feather0"]],"cost":0,"quest":"mcollector"},
    "hbow": {"items":[[40,"dstones"],[2,"pleather"],[1,"feather0"]],"cost":0,"quest":"mcollector"},
    "snakeoil": {"items":[[40,"dstones"],[9000,"rattail"]],"cost":0,"quest":"witch"},
    "elixirfires": {"items":[[1,"cshell"],[2000,"hpot0"]],"cost":0,"quest":"witch"},
    "elixirfzres": {"items":[[50,"bfur"],[10,"mpot0"]],"cost":0,"quest":"witch"},
    "elixirpnres": {"items":[[500,"bwing"],[1,"hpot0"]],"cost":0,"quest":"witch"},
    "daggerofthedead": {"items":[[1,"mbones"],[1,"wand"]],"cost":24000},
    "spearofthedead": {"items":[[2,"mbones"],[1,"spear"]],"cost":24000},
    "staffofthedead": {"items":[[1,"mbones"],[1,"staff"]],"cost":120000},
    "bowofthedead": {"items":[[1,"mbones"],[1,"bow"]],"cost":120000},
    "swordofthedead": {"items":[[1,"mbones"],[1,"sword"]],"cost":24000},
    "bataxe": {"items":[[1,"cryptkey"],[1,"wbasher",7],[1,"essenceoflife"]],"cost":120000},
    "maceofthedead": {"items":[[1,"mbones"],[1,"wbasher"]],"cost":240000},
    "pmaceofthedead": {"items":[[1,"mbones"],[1,"pmace"]],"cost":24000},
    "weaver": {"items":[[1,"bow"],[30,"cocoon"]],"cost":75000},
    "cocoon": {"items":[[1000,"spidersilk"]],"cost":2500},
    "elixirint1": {"items":[[10,"elixirint0"]],"cost":1000},
    "elixirdex1": {"items":[[10,"elixirdex0"]],"cost":1000},
    "elixirvit1": {"items":[[10,"elixirvit0"]],"cost":1000},
    "elixirstr1": {"items":[[10,"elixirstr0"]],"cost":1000},
    "elixirint2": {"items":[[10,"elixirint1"]],"cost":2400},
    "elixirdex2": {"items":[[10,"elixirdex1"]],"cost":2400},
    "elixirvit2": {"items":[[10,"elixirvit1"]],"cost":2400},
    "elixirstr2": {"items":[[10,"elixirstr1"]],"cost":2400},
    "threadneedle": {"items":[[1,"blade",5],[20,"spidersilk"],[20,"ashleaf"]],"cost":120000},
    "brinefang": {"items":[[1,"blade",7],[120,"reefglass"],[1,"cshell"]],"cost":180000},
    "molehook": {"items":[[1,"pickaxe",5],[40,"gemfragment"],[2,"bronzenugget"]],"cost":90000},
    "cinderwand": {"items":[[1,"wand",7],[1,"embercore"],[6,"essenceoffire"],[40,"ashleaf"]],"cost":240000},
    "pollenbow": {"items":[[1,"bow",7],[60,"beewings"],[60,"ashleaf"],[10,"essenceofnature"]],"cost":90000},
    "rimeknuckles": {"items":[[1,"claw",7],[1,"frostcore"],[12,"bfur"],[4,"essenceoffrost"]],"cost":180000},
    "lanternshield": {"items":[[1,"shield",6],[1,"embercore"],[1,"bronzeingot"]],"cost":240000},
    "turtleshard": {"items":[[1,"wshield",6],[80,"reefglass"],[1,"cshell"]],"cost":100000},
    "ratkingbuckler": {"items":[[1,"wshield",4],[30,"rattail"],[20,"ashleaf"],[1,"bronzenugget"]],"cost":40000},
    "stormquiver": {"items":[[1,"alloyquiver",5],[80,"stormfeather"],[8,"essenceofether"]],"cost":500000},
    "thistlequiver": {"items":[[1,"quiver",5],[10,"pleather"],[40,"ashleaf"],[5,"essenceofnature"]],"cost":140000},
    "scribeorb": {"items":[[1,"wbook0",3],[12,"voidthread"],[50,"bwing"],[4,"essenceofether"]],"cost":280000},
    "mossheart": {"items":[[1,"wbook0",4],[2,"verdantcore"],[120,"ashleaf"],[80,"essenceofnature"]],"cost":800000},
    "emberseal": {"items":[[1,"strring",2],[1,"embercore"],[6,"essenceoffire"]],"cost":300000},
    "glacierseal": {"items":[[1,"intring",2],[1,"frostcore"],[6,"essenceoffrost"]],"cost":300000},
    "venomband": {"items":[[1,"dexring",2],[1,"verdantcore"],[12,"poison"],[4,"snakefang"]],"cost":240000},
    "saffronloop": {"items":[[1,"vitearring",2],[1,"goldnugget"],[100,"gemfragment"]],"cost":350000},
    "moonshardearring": {"items":[[1,"intearring",2],[8,"voidthread"],[40,"bwing"],[4,"essenceofether"]],"cost":240000},
    "cloverstud": {"items":[[1,"vitearring",2],[1,"verdantcore"],[40,"ashleaf"],[40,"spores"],[5,"gslime"]],"cost":280000},
    "anchorbelt": {"items":[[1,"hpbelt",2],[150,"reefglass"],[1,"cshell"]],"cost":260000},
    "windbelt": {"items":[[1,"dexbelt",2],[40,"stormfeather"],[4,"essenceofether"]],"cost":300000},
    "knifebelt": {"items":[[1,"dexbelt",2],[30,"spidersilk"],[8,"voidthread"],[20,"bwing"],[12,"poison"]],"cost":350000},
    "gloampendant": {"items":[[1,"dexamulet",2],[30,"voidthread"],[80,"bwing"],[6,"essenceofether"]],"cost":6400000},
    "worldrootcrook": {"items":[[1,"harbringer",8],[1,"sapstone"],[1,"platinumingot"],[3,"goldingot"],[4,"ijx"],[12,"ectoplasm"],[1,"bcandle"]],"cost":250000000},
    "emberhood": {"items":[[1,"mmhat",5],[1,"embercore"],[8,"essenceoffire"],[20,"ashleaf"]],"cost":400000},
    "bogcrown": {"items":[[1,"helmet",7],[1,"verdantcore"],[12,"poison"],[40,"ashleaf"]],"cost":220000},
    "ratworkcoat": {"items":[[1,"coat",5],[30,"rattail"],[40,"ashleaf"]],"cost":75000},
    "reefvest": {"items":[[1,"coat1",7],[200,"reefglass"],[2,"cshell"]],"cost":400000},
    "oathplate": {"items":[[1,"coat1"],[4,"pleather"],[2,"ascale"],[20,"spores"]],"cost":180000},
    "resolutesallet": {"items":[[1,"helmet1",0],[12,"dstones"],[4,"rfangs"]],"cost":240000},
    "silkgrips": {"items":[[1,"gloves",5],[30,"spidersilk"],[8,"voidthread"],[20,"bwing"]],"cost":120000},
    "thundergrips": {"items":[[1,"mrngloves",6],[80,"stormfeather"],[12,"essenceofether"]],"cost":800000},
    "bogwalkers": {"items":[[1,"shoes1",6],[1,"verdantcore"],[12,"poison"],[8,"snakefang"]],"cost":260000},
    "cinderboots": {"items":[[1,"shoes1",6],[1,"embercore"],[8,"essenceoffire"],[20,"ashleaf"]],"cost":280000},
    "rimeboots": {"items":[[1,"shoes1",6],[1,"frostcore"],[8,"essenceoffrost"],[12,"bfur"]],"cost":280000},
    "reedpants": {"items":[[1,"pants",6],[20,"frogt"],[4,"lotusf"],[40,"ashleaf"]],"cost":100000},
    "beastmantle": {"items":[[1,"cape",7],[2,"verdantcore"],[240,"leather"]],"cost":1200000},
    "starcloak": {"items":[[1,"cape",7],[40,"voidthread"],[40,"essenceofether"],[1,"platinumnugget"]],"cost":1800000},
    "cave_locktooth": {"cost":8000,"items":[[6,"cave_amber"],[1,"blade",0],[2,"reefglass"]]},
    "cave_counterweight": {"cost":12000,"items":[[8,"cave_amber"],[1,"wshield",0],[1,"dstones"]]},
    "cave_mothsteps": {"cost":12000,"items":[[6,"cave_amber"],[1,"shoes",0],[2,"beewings"]]},
    "cave_loaded_die": {"cost":16000,"items":[[10,"cave_amber"],[8,"seashell"],[2,"reefglass"]]},
    "cave_tunnelaxe": {"cost":12000,"items":[[8,"cave_amber"],[1,"blade",0],[1,"wbasher",0]]},
    "cave_reedscythe": {"cost":500,"items":[[1,"wbasher",0],[1,"blade",0],[1,"spidersilk"]]},
    "cave_deepaxe": {"cost":480000,"items":[[400,"cave_amber"],[1,"cave_tunnelaxe",0],[10,"gemfragment"],[20,"leather"]]},
    "cave_ambercoat": {"cost":360000,"items":[[300,"cave_amber"],[1,"coat",0],[30,"spidersilk"],[20,"cscale"]]},
  },
  drops: {
    "marketparcel": [[2697000,"scroll0",5],[1977800,"cscroll0",2],[1618200,"seashell",5],[1258600,"leather",2],[899000,"scroll1",1],[359600,"gem1",1],[134850,"cscroll1",1],[35960,"offeringp",1],[8990,"gem0",1],[2000,"duskweavehood",1],[2000,"caravanbrigandine",1],[2000,"mirrorsteelgauntlet",1],[2000,"ironheelboots",1],[2000,"tollkeeperspike",1]],
    "gold": {"base":0.64,"random":0.8,"x10":0.03125,"x50":0.0020833333333333333},
    "maps": {"global_static":[],"global":[[0.0006666666666666666,"anniversarygift"],[0.00002,"slice_strawberry"],[0.00002,"slice_citrus"],[0.00002,"slice_honey"],[0.00002,"slice_mint"],[0.00002,"slice_blueberry"],[0.00002,"slice_nightberry"]],"main":[[0.0007,"ringsj"],[0.0006,"hpamulet"],[0.0006,"hpbelt"],[0.00007,"gem0"],[0.0001,"wcap"],[0.0001,"wshoes"]],"winter_cave":[[0.0005,"open","statring"],[0.000001,"angelwings"]],"winterland":[[0.0001,"wattire"],[0.0005,"open","statring"]],"halloween":[[0.0001,"wgloves"],[0.0001,"wbreeches"],[0.0007,"open","statamulet"]],"spookytown":[[0.0001,"wbreeches"],[0.0007,"open","statbelt"]],"cave":[[0.0001,"wattire"],[0.0001,"wgloves"],[0.0004,"ringsj"],[0.0006,"hpamulet"],[0.0006,"hpbelt"],[0.00008,"gem0"],[0.0000016666666666666667,"cryptkey"]],"maintest":[[0.001,"ringsj"],[0.0007,"hpamulet"],[0.0007,"hpbelt"]],"arena":[[0.00008,"gem0"]],"mansion":[[0.0001,"wbreeches"],[0.00012,"lostearring"]]},
    "monsters_home_server": {"crabxx":[[1,"reefglass",3]],"rharpy":[[0.05,"feather1"],[0.2,"essenceoffrost"]],"phoenix":[[0.5,"stormfeather"],[0.005,"embercore"]],"icegolem":[[1,"essenceoffrost",2],[0.05,"frostcore"]],"dragold":[[1,"essenceoffire"],[0.005,"embercore"]],"franky":[[1,"bandages",10],[0.005,"ectoplasm"]],"mrgreen":[[0.01,"fallen"],[1,"candy0",7],[1,"candy1",14],[0.342857,"candy0",6],[0.342857,"candy1",12]],"mrpumpkin":[[0.01,"fallen"],[1,"candy0",6],[1,"candy1",12],[0.285714,"candy0",4],[0.285714,"candy1",8]]},
    "konami": [[6e-7,"powerglove"],[2e-9,"goldenpowerglove"]],
    "statamulet": [[1,"intamulet"],[1,"stramulet"],[1,"dexamulet"]],
    "statbelt": [[1,"intbelt"],[1,"strbelt"],[1,"dexbelt"]],
    "statring": [[1,"intring"],[1,"vitring"],[1,"dexring"],[1,"strring"]],
    "basicelixir": [[1,"elixirvit0"],[0.1,"elixirvit1"],[0.01,"elixirvit2"],[1,"elixirstr0"],[0.1,"elixirstr1"],[0.01,"elixirstr2"],[1,"elixirdex0"],[0.1,"elixirdex1"],[0.01,"elixirdex2"],[1,"elixirint0"],[0.1,"elixirint1"],[0.01,"elixirint2"]],
    "glitch": [[0.25,"test_orb"],[1,"stealthcape"],[1,"cape"],[1,"horsecape"],[0.25,"horsecapeg"],[0.25,"fcape"],[1,"ecape"],[1,"gcape"],[1,"angelwings"],[1,"tigercape"],[1,"bcape"],[1,"hpot0"],[1,"mpot0"],[1,"hpot1"],[1,"mpot1"],[1,"hpotx"],[1,"mpotx"],[0.25,"fury"],[1,"tigerhelmet"],[1,"rednose"],[1,"helmet"],[0.25,"cyber"],[1,"wcap"],[1,"xmashat"],[1,"ghatb"],[1,"ghatp"],[1,"helmet1"],[1,"mwhelmet"],[1,"mmhat"],[1,"mphat"],[1,"mrnhat"],[1,"mrhood"],[1,"mchat"],[1,"partyhat"],[1,"phelmet"],[0.25,"gphelmet"],[1,"bunnyears"],[1,"eears"],[0.25,"hhelmet"],[0.25,"xhelmet"],[0.25,"spikedhelmet"],[0.1,"luckyt"],[1,"tshirt0"],[1,"tshirt1"],[1,"tshirt2"],[1,"tshirt3"],[1,"tshirt4"],[1,"tshirt88"],[1,"tshirt6"],[1,"tshirt7"],[1,"tshirt8"],[1,"tshirt9"],[1,"coat"],[1,"wattire"],[1,"xmassweater"],[1,"sweaterhs"],[1,"coat1"],[1,"mwarmor"],[1,"mmarmor"],[1,"mparmor"],[1,"mrnarmor"],[1,"mrarmor"],[1,"mcarmor"],[0.25,"harmor"],[0.25,"cdragon"],[0.25,"oxhelmet"],[0.25,"xarmor"],[1,"mcape"],[0.25,"vattire"],[0.1,"warpvest"],[1,"pyjamas"],[1,"epyjamas"],[1,"pants"],[0.25,"fallen"],[1,"wbreeches"],[1,"xmaspants"],[1,"pants1"],[1,"mwpants"],[1,"mmpants"],[1,"mppants"],[1,"mrnpants"],[1,"mrpants"],[1,"mcpants"],[0.25,"starkillers"],[0.25,"hpants"],[0.25,"frankypants"],[0.25,"xpants"],[1,"shoes"],[1,"wshoes"],[1,"iceskates"],[1,"snowboots"],[1,"eslippers"],[1,"wingedboots"],[1,"xmasshoes"],[1,"shoes1"],[1,"mwboots"],[1,"mmshoes"],[1,"mpshoes"],[1,"mrnboots"],[1,"mrboots"],[1,"mcboots"],[0.25,"hboots"],[0.25,"xboots"],[1,"gloves"],[0.25,"vgloves"],[0.25,"vboots"],[0.25,"vcape"],[1,"fierygloves"],[1,"wgloves"],[1,"mittens"],[0.25,"supermittens"],[0.25,"powerglove"],[0.25,"goldenpowerglove"],[0.25,"handofmidas"],[1,"poker"],[1,"gloves1"],[0.25,"mpxgloves"],[1,"mwgloves"],[1,"mmgloves"],[1,"mpgloves"],[1,"mrngloves"],[1,"mrgloves"],[1,"mcgloves"],[0.25,"hgloves"],[0.25,"xgloves"],[1,"vowkeepergloves"],[1,"oathplate"],[1,"resolutesallet"],[1,"claw"],[1,"cclaw"],[1,"throwingstars"],[1,"snowflakes"],[1,"firestars"],[1,"fclaw"],[1,"pclaw"],[1,"stinger"],[1,"dagger"],[1,"daggerofthedead"],[0.25,"dragondagger"],[0.25,"hdagger"],[0.25,"dartgun"],[1,"rod"],[1,"pickaxe"],[1,"bow"],[1,"pouchbow"],[1,"weaver"],[1,"crossbow"],[1,"hbow"],[1,"merry"],[1,"cupid"],[1,"firebow"],[1,"frostbow"],[1,"t2bow"],[0.25,"harpybow"],[0.25,"t3bow"],[1,"bowofthedead"],[0.25,"gbow"],[1,"spear"],[1,"spearofthedead"],[0.25,"scythe"],[1,"blade"],[1,"sword"],[1,"swifty"],[1,"fsword"],[1,"rapier"],[1,"basher"],[1,"bataxe"],[1,"fireblade"],[1,"swordofthedead"],[1,"woodensword"],[0.25,"heartwood"],[1,"glolipop"],[1,"ololipop"],[1,"mace"],[1,"xmace"],[1,"wbasher"],[0.25,"hammer"],[0.25,"vhammer"],[0.25,"vstaff"],[0.25,"vdagger"],[0.25,"vsword"],[1,"maceofthedead"],[0.25,"pmaceofthedead"],[1,"carrotsword"],[1,"candycanesword"],[1,"pinkie"],[1,"wand"],[1,"broom"],[1,"staff"],[0.25,"gstaff"],[1,"sparkstaff"],[1,"slimestaff"],[1,"mushroomstaff"],[1,"firestaff"],[1,"ornamentstaff"],[1,"staffofthedead"],[1,"froststaff"],[1,"oozingterror"],[1,"harbringer"],[1,"pmace"],[0.25,"lmace"],[1,"concordmace"],[1,"shield"],[1,"tigershield"],[0.25,"dawnwardaegis"],[0.25,"xshield"],[0.25,"mshield"],[0.25,"exoarm"],[0.25,"lantern"],[1,"sshield"],[1,"wshield"],[1,"wbook0"],[1,"wbook1"],[1,"wbookhs"],[1,"quiver"],[1,"t2quiver"],[1,"alloyquiver"],[0.25,"amuletofm"],[0.25,"northstar"],[0.25,"bfangamulet"],[0.25,"mpxamulet"],[0.25,"suckerpunch"],[0.25,"vring"],[0.1,"trigger"],[0.1,"zapper"],[1,"goldring"],[1,"armorring"],[1,"resistancering"],[0.25,"ringofluck"],[0.25,"ringhs"],[1,"molesteeth"],[0.25,"mearring"],[1,"ctristone"],[1,"cdarktristone"],[1,"skullamulet"],[1,"spookyamulet"],[1,"hpamulet"],[0.25,"snring"],[0.25,"sanguine"],[1,"dexamulet"],[1,"stramulet"],[1,"intamulet"],[1,"t2stramulet"],[1,"t2intamulet"],[1,"t2dexamulet"],[1,"warmscarf"],[1,"hpbelt"],[0.25,"mpxbelt"],[1,"lbelt"],[1,"strbelt"],[1,"mbelt"],[1,"sbelt"],[1,"santasbelt"],[1,"dexbelt"],[1,"intbelt"],[1,"ringsj"],[0.25,"solitaire"],[1,"vitring"],[1,"strring"],[1,"intring"],[1,"dexring"],[1,"cring"],[1,"cearring"],[1,"intearring"],[1,"strearring"],[1,"dexearring"],[1,"dexearringx"],[1,"vitearring"],[1,"cscroll0"],[1,"cscroll1"],[1,"cscroll2"],[1,"cscroll3"],[1,"scroll0"],[1,"scroll1"],[1,"scroll2"],[1,"scroll3"],[1,"strscroll"],[1,"intscroll"],[1,"dexscroll"],[1,"vitscroll"],[1,"forscroll"],[1,"evasionscroll"],[1,"reflectionscroll"],[1,"goldscroll"],[1,"luckscroll"],[1,"xpscroll"],[1,"armorscroll"],[1,"resistancescroll"],[1,"speedscroll"],[1,"lifestealscroll"],[1,"manastealscroll"],[1,"rpiercingscroll"],[1,"apiercingscroll"],[1,"critscroll"],[1,"dreturnscroll"],[1,"frequencyscroll"],[1,"mpcostscroll"],[1,"outputscroll"],[1,"offering"],[1,"offeringp"],[1,"offeringx"],[1,"cosmo0"],[1,"cosmo1"],[1,"cosmo2"],[1,"cosmo3"],[1,"cosmo4"],[1,"cosmo5"],[1,"xptome"],[1,"licence"],[1,"xpbooster"],[1,"luckbooster"],[1,"goldbooster"],[1,"networkcard"],[1,"qubics"],[1,"gem0"],[1,"gem1"],[1,"gem2"],[1,"gem3"],[1,"candypop"],[1,"candy0"],[1,"candy1"],[1,"bugbountybox"],[1,"weaponbox"],[1,"armorbox"],[1,"mistletoe"],[1,"candycane"],[1,"gift0"],[1,"gift1"],[1,"redenvelope"],[1,"redenvelopev2"],[1,"redenvelopev3"],[1,"redenvelopev4"],[1,"greenenvelope"],[1,"brownenvelope"],[1,"essenceoffrost"],[1,"essenceoffire"],[1,"essenceofether"],[1,"essenceofnature"],[1,"essenceoflife"],[1,"essenceofgreed"],[1,"emptyjar"],[1,"bottleofxp"],[1,"nheart"],[1,"mysterybox"],[1,"troll"],[1,"brownegg"],[1,"whiteegg"],[1,"gslime"],[1,"crabclaw"],[1,"beewings"],[1,"pleather"],[1,"spores"],[1,"lotusf"],[1,"frogt"],[1,"snakefang"],[1,"rattail"],[1,"ascale"],[1,"ink"],[1,"ijx"],[1,"smush"],[1,"carrot"],[1,"bfur"],[1,"bandages"],[1,"cocoon"],[1,"tshell"],[1,"dstones"],[1,"bwing"],[1,"bfang"],[1,"sstinger"],[1,"svenom"],[1,"pstem"],[1,"watercore"],[1,"ectoplasm"],[1,"rfur"],[1,"cshell"],[1,"bcandle"],[1,"lspores"],[1,"trinkets"],[1,"rfangs"],[1,"btusk"],[1,"drapes"],[1,"stand0"],[1,"tracker"],[1,"computer"],[1,"supercomputer"],[1,"stick"],[1,"coal"],[1,"5bucks"],[1,"confetti"],[1,"firecrackers"],[1,"smoke"],[1,"snowball"],[1,"pvptoken"],[1,"funtoken"],[1,"monstertoken"],[1,"friendtoken"],[1,"emptyheart"],[1,"fieldgen0"],[1,"seashell"],[1,"leather"],[1,"gemfragment"],[1,"ornament"],[1,"lostearring"],[1,"stonekey"],[1,"cryptkey"],[1,"frozenkey"],[1,"tombkey"],[1,"spiderkey"],[1,"bkey"],[1,"ukey"],[1,"dkey"],[1,"x0"],[1,"x1"],[1,"x2"],[1,"x3"],[1,"x4"],[1,"x5"],[1,"x6"],[1,"x7"],[1,"x8"],[1,"xbox"],[1,"egg0"],[1,"egg1"],[1,"egg2"],[1,"egg3"],[1,"egg4"],[1,"egg5"],[1,"egg6"],[1,"egg7"],[1,"egg8"],[1,"goldenegg"],[1,"basketofeggs"],[1,"frozenstone"],[1,"orbg"],[1,"tigerstone"],[0.25,"vorb"],[1,"orbofvit"],[1,"orbofint"],[1,"orbofstr"],[1,"orbofdex"],[1,"orboffire"],[1,"orboffrost"],[1,"orbofplague"],[1,"orbofresolve"],[1,"orba"],[0.25,"orboftemporal"],[0.25,"orbofsc"],[1,"charmer"],[0.25,"rabbitsfoot"],[1,"talkingskull"],[1,"jacko"],[1,"ftrinket"],[1,"eggnog"],[1,"vblood"],[1,"gum"],[1,"hotchocolate"],[1,"pumpkinspice"],[1,"cake"],[1,"greenbomb"],[1,"swirlipop"],[1,"xshot"],[1,"espresso"],[1,"whiskey"],[1,"wine"],[1,"ale"],[1,"pico"],[1,"blue"],[1,"bunnyelixir"],[1,"elixirvit0"],[1,"elixirvit1"],[1,"elixirvit2"],[1,"elixirstr0"],[1,"elixirstr1"],[1,"elixirstr2"],[1,"elixirdex0"],[1,"elixirdex1"],[1,"elixirdex2"],[1,"elixirint0"],[1,"elixirint1"],[1,"elixirint2"],[1,"elixirluck"],[1,"elixirfires"],[1,"elixirfzres"],[1,"elixirpnres"],[1,"poison"],[1,"shadowstone"],[1,"mbones"],[1,"cscale"],[1,"snakeoil"],[1,"feather0"],[1,"feather1"],[1,"bronzeingot"],[1,"goldingot"],[1,"platinumingot"],[1,"bronzenugget"],[1,"goldnugget"],[1,"platinumnugget"],[1,"electronics"],[1,"spidersilk"],[1,"flute"],[1,"puppyer"],[1,"ashleaf"],[1,"reefglass"],[1,"stormfeather"],[1,"voidthread"],[1,"embercore"],[1,"frostcore"],[1,"verdantcore"],[5,"glitch",2]],
    "lglitch": [[0.1,"test_orb"],[0.1,"stealthcape"],[1,"cape"],[0.1,"horsecape"],[0.1,"horsecapeg"],[0.01,"fcape"],[1,"ecape"],[1,"gcape"],[0.1,"angelwings"],[0.1,"tigercape"],[0.1,"bcape"],[1,"hpot0"],[1,"mpot0"],[1,"hpot1"],[1,"mpot1"],[1,"hpotx"],[1,"mpotx"],[0.01,"fury"],[0.1,"tigerhelmet"],[1,"rednose"],[1,"helmet"],[0.1,"cyber"],[1,"wcap"],[1,"xmashat"],[0.1,"ghatb"],[0.1,"ghatp"],[1,"helmet1"],[0.1,"mwhelmet"],[0.1,"mmhat"],[0.1,"mphat"],[0.1,"mrnhat"],[0.1,"mrhood"],[0.1,"mchat"],[1,"partyhat"],[0.1,"phelmet"],[0.1,"gphelmet"],[1,"bunnyears"],[1,"eears"],[0.1,"hhelmet"],[0.1,"xhelmet"],[0.1,"spikedhelmet"],[0.01,"luckyt"],[1,"tshirt0"],[1,"tshirt1"],[1,"tshirt2"],[1,"tshirt3"],[1,"tshirt4"],[1,"tshirt88"],[1,"tshirt6"],[1,"tshirt7"],[1,"tshirt8"],[1,"tshirt9"],[1,"coat"],[1,"wattire"],[1,"xmassweater"],[0.1,"sweaterhs"],[1,"coat1"],[0.1,"mwarmor"],[0.1,"mmarmor"],[0.1,"mparmor"],[0.1,"mrnarmor"],[0.1,"mrarmor"],[0.1,"mcarmor"],[0.1,"harmor"],[0.01,"cdragon"],[0.01,"oxhelmet"],[0.1,"xarmor"],[0.1,"mcape"],[0.1,"vattire"],[0.01,"warpvest"],[0.1,"pyjamas"],[1,"epyjamas"],[1,"pants"],[0.01,"fallen"],[1,"wbreeches"],[1,"xmaspants"],[0.1,"pants1"],[0.1,"mwpants"],[0.1,"mmpants"],[0.1,"mppants"],[0.1,"mrnpants"],[0.1,"mrpants"],[0.1,"mcpants"],[0.01,"starkillers"],[0.1,"hpants"],[0.1,"frankypants"],[0.01,"xpants"],[1,"shoes"],[1,"wshoes"],[0.1,"iceskates"],[0.1,"snowboots"],[1,"eslippers"],[0.1,"wingedboots"],[1,"xmasshoes"],[0.1,"shoes1"],[0.1,"mwboots"],[0.1,"mmshoes"],[0.1,"mpshoes"],[0.1,"mrnboots"],[0.1,"mrboots"],[0.1,"mcboots"],[0.1,"hboots"],[0.01,"xboots"],[1,"gloves"],[0.1,"vgloves"],[0.1,"vboots"],[0.1,"vcape"],[0.1,"fierygloves"],[1,"wgloves"],[1,"mittens"],[0.1,"supermittens"],[0.1,"powerglove"],[0.01,"goldenpowerglove"],[0.1,"handofmidas"],[1,"poker"],[1,"gloves1"],[0.01,"mpxgloves"],[0.1,"mwgloves"],[0.1,"mmgloves"],[0.1,"mpgloves"],[0.1,"mrngloves"],[0.1,"mrgloves"],[0.1,"mcgloves"],[0.1,"hgloves"],[0.1,"xgloves"],[1,"vowkeepergloves"],[0.1,"oathplate"],[0.1,"resolutesallet"],[1,"claw"],[1,"cclaw"],[0.1,"throwingstars"],[0.1,"snowflakes"],[0.1,"firestars"],[0.1,"fclaw"],[0.1,"pclaw"],[1,"stinger"],[0.1,"dagger"],[0.1,"daggerofthedead"],[0.1,"dragondagger"],[0.1,"hdagger"],[0.01,"dartgun"],[1,"rod"],[1,"pickaxe"],[1,"bow"],[1,"pouchbow"],[1,"weaver"],[0.1,"crossbow"],[1,"hbow"],[0.1,"merry"],[0.1,"cupid"],[0.1,"firebow"],[0.1,"frostbow"],[0.1,"t2bow"],[0.1,"harpybow"],[0.1,"t3bow"],[0.1,"bowofthedead"],[0.1,"gbow"],[0.1,"spear"],[0.1,"spearofthedead"],[0.01,"scythe"],[1,"blade"],[1,"sword"],[1,"swifty"],[0.1,"fsword"],[0.1,"rapier"],[0.1,"basher"],[0.1,"bataxe"],[0.1,"fireblade"],[0.1,"swordofthedead"],[0.1,"woodensword"],[0.01,"heartwood"],[1,"glolipop"],[1,"ololipop"],[1,"mace"],[1,"xmace"],[1,"wbasher"],[0.1,"hammer"],[0.01,"vhammer"],[0.01,"vstaff"],[0.01,"vdagger"],[0.01,"vsword"],[0.1,"maceofthedead"],[0.1,"pmaceofthedead"],[0.1,"carrotsword"],[0.1,"candycanesword"],[0.1,"pinkie"],[1,"wand"],[1,"broom"],[1,"staff"],[0.1,"gstaff"],[0.1,"sparkstaff"],[1,"slimestaff"],[1,"mushroomstaff"],[0.1,"firestaff"],[0.1,"ornamentstaff"],[0.1,"staffofthedead"],[0.1,"froststaff"],[0.1,"oozingterror"],[0.1,"harbringer"],[0.1,"pmace"],[0.1,"lmace"],[0.1,"concordmace"],[1,"shield"],[0.1,"tigershield"],[0.1,"dawnwardaegis"],[0.1,"xshield"],[0.1,"mshield"],[0.01,"exoarm"],[0.1,"lantern"],[1,"sshield"],[1,"wshield"],[1,"wbook0"],[0.1,"wbook1"],[0.1,"wbookhs"],[1,"quiver"],[0.1,"t2quiver"],[0.1,"alloyquiver"],[0.01,"amuletofm"],[0.01,"northstar"],[0.01,"bfangamulet"],[0.01,"mpxamulet"],[0.1,"suckerpunch"],[0.1,"vring"],[0.01,"trigger"],[0.01,"zapper"],[0.01,"goldring"],[0.1,"armorring"],[0.1,"resistancering"],[0.01,"ringofluck"],[0.01,"ringhs"],[0.1,"molesteeth"],[0.01,"mearring"],[1,"ctristone"],[1,"cdarktristone"],[1,"skullamulet"],[0.1,"spookyamulet"],[1,"hpamulet"],[0.1,"snring"],[0.01,"sanguine"],[1,"dexamulet"],[1,"stramulet"],[1,"intamulet"],[0.1,"t2stramulet"],[0.1,"t2intamulet"],[0.1,"t2dexamulet"],[1,"warmscarf"],[1,"hpbelt"],[0.1,"mpxbelt"],[1,"lbelt"],[1,"strbelt"],[0.1,"mbelt"],[0.1,"sbelt"],[0.1,"santasbelt"],[1,"dexbelt"],[1,"intbelt"],[1,"ringsj"],[0.1,"solitaire"],[1,"vitring"],[1,"strring"],[1,"intring"],[1,"dexring"],[0.1,"cring"],[0.1,"cearring"],[1,"intearring"],[1,"strearring"],[1,"dexearring"],[1,"dexearringx"],[1,"vitearring"],[1,"cscroll0"],[0.1,"cscroll1"],[0.01,"cscroll2"],[0.01,"cscroll3"],[1,"scroll0"],[1,"scroll1"],[0.1,"scroll2"],[0.01,"scroll3"],[1,"strscroll"],[1,"intscroll"],[1,"dexscroll"],[1,"vitscroll"],[1,"forscroll"],[1,"evasionscroll"],[1,"reflectionscroll"],[1,"goldscroll"],[1,"luckscroll"],[1,"xpscroll"],[1,"armorscroll"],[1,"resistancescroll"],[1,"speedscroll"],[1,"lifestealscroll"],[1,"manastealscroll"],[1,"rpiercingscroll"],[1,"apiercingscroll"],[1,"critscroll"],[1,"dreturnscroll"],[1,"frequencyscroll"],[1,"mpcostscroll"],[1,"outputscroll"],[0.01,"offering"],[0.1,"offeringp"],[0.01,"offeringx"],[0.01,"cosmo0"],[0.01,"cosmo1"],[0.1,"cosmo2"],[0.01,"cosmo3"],[0.01,"cosmo4"],[0.01,"cosmo5"],[0.1,"xptome"],[0.01,"licence"],[0.01,"xpbooster"],[0.01,"luckbooster"],[0.01,"goldbooster"],[0.01,"networkcard"],[0.01,"qubics"],[0.1,"gem0"],[1,"gem1"],[0.1,"gem2"],[0.1,"gem3"],[1,"candypop"],[0.1,"candy0"],[1,"candy1"],[0.1,"bugbountybox"],[0.1,"weaponbox"],[0.1,"armorbox"],[1,"mistletoe"],[1,"candycane"],[1,"gift0"],[1,"gift1"],[1,"redenvelope"],[1,"redenvelopev2"],[1,"redenvelopev3"],[1,"redenvelopev4"],[1,"greenenvelope"],[1,"brownenvelope"],[1,"essenceoffrost"],[1,"essenceoffire"],[1,"essenceofether"],[1,"essenceofnature"],[1,"essenceoflife"],[0.01,"essenceofgreed"],[1,"emptyjar"],[0.01,"bottleofxp"],[0.01,"nheart"],[0.01,"mysterybox"],[1,"troll"],[1,"brownegg"],[1,"whiteegg"],[1,"gslime"],[1,"crabclaw"],[1,"beewings"],[1,"pleather"],[1,"spores"],[1,"lotusf"],[1,"frogt"],[1,"snakefang"],[1,"rattail"],[1,"ascale"],[1,"ink"],[0.1,"ijx"],[1,"smush"],[1,"carrot"],[1,"bfur"],[1,"bandages"],[1,"cocoon"],[1,"tshell"],[1,"dstones"],[1,"bwing"],[1,"bfang"],[1,"sstinger"],[1,"svenom"],[1,"pstem"],[0.1,"watercore"],[0.1,"ectoplasm"],[1,"rfur"],[1,"cshell"],[0.1,"bcandle"],[1,"lspores"],[0.1,"trinkets"],[1,"rfangs"],[1,"btusk"],[1,"drapes"],[1,"stand0"],[1,"tracker"],[0.01,"computer"],[0.01,"supercomputer"],[0.1,"stick"],[1,"coal"],[1,"5bucks"],[1,"confetti"],[1,"firecrackers"],[1,"smoke"],[1,"snowball"],[1,"pvptoken"],[1,"funtoken"],[1,"monstertoken"],[1,"friendtoken"],[1,"emptyheart"],[0.1,"fieldgen0"],[1,"seashell"],[1,"leather"],[1,"gemfragment"],[1,"ornament"],[0.1,"lostearring"],[1,"stonekey"],[1,"cryptkey"],[1,"frozenkey"],[1,"tombkey"],[1,"spiderkey"],[0.1,"bkey"],[0.01,"ukey"],[0.01,"dkey"],[1,"x0"],[1,"x1"],[1,"x2"],[1,"x3"],[1,"x4"],[1,"x5"],[1,"x6"],[1,"x7"],[1,"x8"],[0.1,"xbox"],[1,"egg0"],[1,"egg1"],[1,"egg2"],[1,"egg3"],[1,"egg4"],[1,"egg5"],[1,"egg6"],[1,"egg7"],[1,"egg8"],[0.1,"goldenegg"],[1,"basketofeggs"],[1,"frozenstone"],[0.1,"orbg"],[0.1,"tigerstone"],[0.01,"vorb"],[0.1,"orbofvit"],[0.1,"orbofint"],[0.1,"orbofstr"],[0.1,"orbofdex"],[0.1,"orboffire"],[0.1,"orboffrost"],[0.1,"orbofplague"],[0.1,"orbofresolve"],[0.1,"orba"],[0.1,"orboftemporal"],[0.1,"orbofsc"],[0.1,"charmer"],[0.1,"rabbitsfoot"],[0.1,"talkingskull"],[0.1,"jacko"],[0.1,"ftrinket"],[1,"eggnog"],[0.1,"vblood"],[1,"gum"],[1,"hotchocolate"],[1,"pumpkinspice"],[1,"cake"],[1,"greenbomb"],[1,"swirlipop"],[1,"xshot"],[1,"espresso"],[0.1,"whiskey"],[1,"wine"],[1,"ale"],[0.1,"pico"],[0.1,"blue"],[1,"bunnyelixir"],[1,"elixirvit0"],[1,"elixirvit1"],[0.1,"elixirvit2"],[1,"elixirstr0"],[1,"elixirstr1"],[0.1,"elixirstr2"],[1,"elixirdex0"],[1,"elixirdex1"],[0.1,"elixirdex2"],[1,"elixirint0"],[1,"elixirint1"],[0.1,"elixirint2"],[0.1,"elixirluck"],[0.1,"elixirfires"],[0.1,"elixirfzres"],[0.1,"elixirpnres"],[1,"poison"],[1,"shadowstone"],[1,"mbones"],[1,"cscale"],[1,"snakeoil"],[1,"feather0"],[1,"feather1"],[1,"bronzeingot"],[0.1,"goldingot"],[0.01,"platinumingot"],[1,"bronzenugget"],[0.1,"goldnugget"],[0.01,"platinumnugget"],[1,"electronics"],[1,"spidersilk"],[0.01,"flute"],[1,"puppyer"],[1,"ashleaf"],[1,"reefglass"],[1,"stormfeather"],[1,"voidthread"],[0.1,"embercore"],[0.1,"frostcore"],[0.1,"verdantcore"]],
    "gemfragment": [[0.5,"gem0"],[0.00001,"fury"],[1,"t2stramulet"],[1,"t2intamulet"],[1,"t2dexamulet"]],
    "seashell": [[0.000001,"vitscroll",10],[1,"open","basicelixir"],[0.00002,"fury"]],
    "leather": [[20,"cape"],[1,"bcape"],[0.5,"open","armorbox"]],
    "lostearring0": [[1,"open","armorbox"]],
    "lostearring1": [[1,"open","weaponbox"]],
    "lostearring2": [[1,"wbook1"],[0.25,"t2quiver"]],
    "lostearring3": [[0.5,"fury"],[5,"handofmidas"]],
    "lostearring4": [[1,"hhelmet"],[0.8,"harmor"],[1,"hpants"],[1.1,"hgloves"],[0.5,"hboots"],[0.1,"xhelmet"],[0.08,"xarmor"],[0.1,"xpants"],[0.11,"xgloves"],[0.05,"xboots"]],
    "mistletoe": [[0.12,"eggnog"],[1,"hotchocolate"],[1,"warmscarf"],[1,"snowball",10],[0.1,"santasbelt"],[1,"candycanesword"],[1,"ornamentstaff"],[0.8,"merry"],[0.05,"mshield"],[1,"rednose"],[1,"xmashat"],[1,"xmasshoes"],[0.8,"xmassweater"],[1,"xmaspants"],[0.8,"mittens"],[0.02,"angelwings"],[0.008,"supermittens"],[0.0001,"mearring"],[3.6,"open","gem0"]],
    "candycane": [[0.05,"open","xN"],[0.1,"eggnog"],[1,"hotchocolate"],[1,"warmscarf"],[1,"snowball",10],[0.1,"snowflakes"],[0.1,"santasbelt"],[1,"candycanesword"],[1,"ornamentstaff"],[0.8,"merry"],[0.05,"mshield"],[1,"rednose"],[1,"xmashat"],[1,"xmasshoes"],[1,"xmassweater"],[1,"xmaspants"],[1,"mittens"],[0.02,"angelwings"],[0.008,"supermittens"],[3.6,"open","gem0"],[0.00001,"northstar"],[0.01,"shells",200]],
    "5bucks": [[0.02,"5bucks",2],[1,"shells",800]],
    "ornament": [[0.1,"eggnog"],[1,"hotchocolate"],[1,"warmscarf"],[1,"snowball",10],[0.1,"santasbelt"],[1,"candycanesword"],[1,"ornamentstaff"],[0.05,"mshield"],[0.8,"merry"],[1,"rednose"],[1,"xmashat"],[1,"xmasshoes"],[0.8,"xmassweater"],[1,"xmaspants"],[0.8,"mittens"],[0.02,"angelwings"],[0.012,"supermittens"],[0.001,"orboftemporal"],[3.6,"open","gem0"]],
    "xbox": [[1,"open","armorx"],[1,"harbringer"],[1,"t2quiver"],[0.1,"orboftemporal"],[0.1,"exoarm"],[0.06,"fury"],[0.12,"starkillers"],[0.01,"northstar"]],
    "redenvelope": [[1000,"gold",500000],[1,"gold",100000000],[10,"cdragon"],[40,"puppyer"]],
    "redenvelopev2_shouldhavebeen": [[2000,"gold",50000],[1,"gold",10000000],[300,"firecrackers"],[0.1,"dragondagger"],[1,"cdragon"]],
    "redenvelopev2": [[2000,"gold",500000],[2,"gold",10000000],[3000,"firecrackers"],[1,"dragondagger"],[1,"cdragon"]],
    "redenvelopev3": [[2000,"gold",50000],[1,"gold",10000000],[300,"firecrackers"],[0.1,"dragondagger"],[1,"cdragon"]],
    "redenvelopev4": [[2000,"gold",50000],[1,"gold",10000000],[300,"firecrackers"],[0.1,"dragondagger"],[1,"cdragon"]],
    "greenenvelope": [[2000,"gold",50000],[1,"gold",10000000],[300,"firecrackers"],[0.1,"dragondagger",null,null,"lucky"],[0.3,"lmace",null,null,"lucky"],[1,"oxhelmet",null,null,"lucky"],[0.1,"cdragon",null,null,"lucky"],[0.1,"snakeoil"]],
    "brownenvelope": [[2000,"gold",50000],[1,"gold",10000000],[300,"firecrackers"],[0.1,"dragondagger",null,null,"lucky"],[0.3,"lmace",null,null,"lucky"],[1,"oxhelmet",null,null,"lucky"],[0.1,"cdragon",null,null,"lucky"],[0.1,"snakeoil"],[0.3,"horsecapeg"]],
    "eastereggs": [[1,"egg0"],[1,"egg1"],[1,"egg2"],[1,"egg3"],[1,"egg4"],[1,"egg5"],[1,"egg6"],[1,"egg7"],[1,"egg8"]],
    "xN": [[1,"x0"],[1,"x1"],[1,"x2"],[1,"x3"],[1,"x4"],[1,"x5"],[1,"x6"],[1,"x7"],[1,"x8"]],
    "goldenegg": [[100,"gold",1000000],[10,"gold",10000000],[1,"gold",100000000]],
    "basketofeggs": [[1,"bunnyelixir"],[1,"eears"],[1,"epyjamas"],[1,"ecape"],[1,"eslippers"],[0.5,"carrotsword"],[0.1,"bataxe"],[0.04,"pinkie"],[0.04,"oozingterror"],[0.04,"harbringer"],[0.001,"rabbitsfoot"]],
    "gift0": [[1,"ftrinket"],[1,"poker"],[0.5,"partyhat"],[0.008,"mysterybox"],[0.1,"cake"],[0.5,"open","armorx"],[0.18,"scroll3"]],
    "gift1": [[1,"open","thrash"],[0.4,"cake"],[0.2,"poker"],[1,"confetti"],[0.8,"partyhat"],[0.1,"gift0"],[0.1,"open","armorbox"],[0.05,"ftrinket"],[0.006,"scroll3"],[0.006,"mysterybox"],[0.002,"offering"],[0.0003,"luckbooster"]],
    "anniversary_equipment": [[15,"candleward"],[15,"paradequiver"],[14,"homecominghelm"],[14,"homecomingcoat"],[14,"homecomingcape"],[10,"guestbook"],[10,"reunionbow"],[8,"keepsakependant"]],
    "anniversarygift": [[608910,"gold",5000],[200000,"gold",20000],[190000,"open","anniversary_legacy"],[990,"open","anniversary_equipment"],[99,"cxjar",1,"makeawish"],[1,"cxjar",1,"ikissyou"]],
    "anniversary_kiss": [[1,"cxjar",1,"ikissyou"],[999,"empty"]],
    "sixcake_bonus": [[1,"anniversarygift",3],[0.00001,"cxjar",1,"ikissyou"]],
    "thrash": [[1,"coat"],[1,"shoes"],[1,"pants"],[1,"gloves"],[1,"helmet"],[1,"empty"]],
    "gem0": [[0.5,"weaponbox"],[1.5,"armorbox"],[0.5,"gold",100000],[1,"gold",200000],[1,"gold",200000],[1,"gold",400000],[0.5,"gold",800000],[0.1,"gold",1600000],[0.1,"gold",3200000],[0.05,"gold",6400000],[0.05,"offering"],[1,"scroll1",10],[0.5,"cscroll1",4],[0.001,"shells",200],[0.0001,"scroll3",1],[0.0001,"cscroll3",1]],
    "gem1_old": [[0.1,"weaponbox"],[0.3,"armorbox"],[0.1,"gem0"],[3,"gold",50000],[2,"gold",100000],[0.5,"gold",200000],[0.1,"gold",400000],[0.01,"gold",800000],[0.001,"gold",1600000],[0.001,"gold",3200000],[0.001,"offering"],[0.5,"scroll0",75],[0.5,"cscroll0",8],[0.2,"scroll1",2],[0.2,"cscroll1",1],[0.001,"shells",50]],
    "gem1": [[0.1,"weaponbox"],[0.3,"armorbox"],[0.001,"offering"],[0.001,"shells",50],[1,"open","thrash"],[0.012,"gemfragment"]],
    "candypop": [[1,"weaponbox"],[1,"armorbox"],[10,"gold",10000],[10,"hpot1",100],[10,"mpot1",100],[10,"scroll0",5],[5,"cscroll0",2],[1,"scroll1",1],[0.5,"cscroll1",1],[0.0001,"shells",50],[0.1,"emptyheart"],[1,"cupid"]],
    "candy0": [[0.008,"spookyamulet"],[1,"gold",480000],[0.0005,"cxjar",1,"hat410"],[0.001,"vblood"],[0.12,"lantern"],[0.1,"talkingskull"],[1,"jacko"],[0.1,"gphelmet"],[1,"throwingstars"],[2,"pumpkinspice"],[0.1,"candy0",5],[1,"open","weaponofthedead"],[0.008,"mysterybox"],[0.001,"gbow"],[0.0005,"starkillers"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.0005,"fury"],[0.1,"open","armorx"]],
    "candy1": [[0.8,"skullamulet"],[0.05,"broom"],[1,"gold",80000],[0.03,"lantern"],[0.8,"phelmet"],[4.5,"smoke"],[4.5,"pumpkinspice"],[0.4,"candy0"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.0001,"starkillers"],[0.0001,"fury"],[0.0012,"handofmidas"],[0.007,"harbringer"],[0.008,"oozingterror"],[0.001,"open","armorx"],[0.0001,"cxjar",1,"hairdo609"]],
    "candy0v2": [[0.12,"lantern"],[1,"gphelmet"],[1,"throwingstars"],[2,"pumpkinspice"],[0.1,"candy0v2",5],[1,"open","weaponofthedead"],[0.008,"mysterybox"],[0.002,"starkillers"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.001,"fury"],[0.1,"open","armorx"]],
    "candy1v2": [[0.03,"lantern"],[0.8,"phelmet"],[4.5,"smoke"],[4.5,"pumpkinspice"],[0.4,"candy0v2"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.0012,"starkillers"],[0.0012,"fury"],[0.0012,"handofmidas"],[0.004,"harbringer"],[0.001,"open","armorx"]],
    "candy0v3": [[1,"gold",480000],[0.001,"vblood"],[0.12,"lantern"],[0.1,"talkingskull"],[1,"jacko"],[0.1,"gphelmet"],[1,"throwingstars"],[2,"pumpkinspice"],[0.1,"candy0v3",5],[1,"open","weaponofthedead"],[0.008,"mysterybox"],[0.002,"starkillers"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.001,"fury"],[0.1,"open","armorx"]],
    "candy1v3": [[1,"gold",80000],[0.03,"lantern"],[0.8,"phelmet"],[4.5,"smoke"],[4.5,"pumpkinspice"],[0.4,"candy0v3"],[0.002,"swirlipop"],[0.002,"greenbomb"],[0.0012,"starkillers"],[0.0012,"fury"],[0.0012,"handofmidas"],[0.004,"harbringer"],[0.001,"open","armorx"]],
    "abtesting": [[1,"pvptoken"],[1,"pvptoken",2],[1,"pvptoken",3],[0.5,"pvptoken",4],[0.25,"pvptoken",5],[0.125,"pvptoken",6],[0.0675,"pvptoken",20],[0.0025,"fury"]],
    "abtesting_loser": [[1,"pvptoken"],[0.5,"empty"]],
    "weaponofthedead": [[1,"bowofthedead"],[1,"swordofthedead"],[1,"maceofthedead"],[1,"pmaceofthedead"],[1,"staffofthedead"],[1,"daggerofthedead"]],
    "bugbountybox": [[1,"glitch"]],
    "apologybox": [[1,"glitch"]],
    "f1": [[14,"coat1"],[22,"helmet1"],[20,"pants1"],[22,"gloves1"],[14,"shoes1"],[0.5,"open","lglitch"]],
    "m1": [[200,"gemfragment"],[1,"bronzenugget"],[0.5,"goldnugget"],[0.1,"platinumnugget"],[0.1,"cxjar",1,"hearts_single"]],
    "m2": [[100,"empty"],[10,"wbook0"],[0.1,"wbook1"]],
    "armorbox": [[14,"coat1"],[22,"helmet1"],[20,"pants1"],[1,"hhelmet"],[0.8,"harmor"],[1,"hpants"],[1.1,"hgloves"],[0.5,"hboots"],[22,"gloves1"],[0.1,"xhelmet"],[0.08,"xarmor"],[0.1,"xpants"],[0.11,"xgloves"],[0.05,"xboots"],[0.005,"fury"],[0.005,"starkillers"],[14,"shoes1"]],
    "armorx": [[1,"hhelmet"],[0.8,"harmor"],[1,"hpants"],[1.1,"hgloves"],[0.5,"hboots"],[0.1,"xhelmet"],[0.08,"xarmor"],[0.1,"xpants"],[0.11,"xgloves"],[0.05,"xboots"]],
    "mysterybox": [[70,"open","armorx"],[20,"scroll3"],[4,"cscroll3"],[1,"warpvest"],[1,"scroll4"]],
    "test": [[1,"armorbox"],[1,"open","lightmage"]],
    "lightmage": [[1,"hpot0"],[1,"mpot0"]],
    "weaponbox": [[1,"throwingstars"],[0.05,"harbringer"],[0.04,"oozingterror"],[1.4,"t2bow"],[1,"basher"],[1,"spear"],[1,"dagger"],[0.5,"pmace"],[1,"fireblade"],[0.8,"firestaff"],[0.8,"firebow"],[0.04,"t3bow"],[0.02,"hammer"],[0.1,"rapier"],[1,"sword"],[0.2,"crossbow"]],
    "jewellerybox": [[1,"hpamulet"],[1,"hpbelt"]],
    "quiver": [[1,"leather"],[0.5,"leather"]],
    "troll": [[100,"tshirt0"],[100,"tshirt1"],[100,"tshirt2"],[20,"tshirt3"],[10,"tshirt4"],[0.1,"tshirt88"],[1,"tshirt6"],[1,"tshirt7"],[0.8,"tshirt8"],[0.8,"tshirt9"],[0.0001,"luckyt"]],
    "skins": {"gold":[],"silver":["mwarrior_cool","mnwarrior"],"bronze":[],"normal":[]},
    "cosmo0": [[0.5,"cx","marmor10a"],[1,"cx","marmor10b"],[0.8333333333333334,"cx","marmor10c"],[1,"cx","marmor10g"],[1,"cx","marmor10h"],[1,"cx","marmor11a"],[0.5,"cx","marmor11b"],[1,"cx","marmor11c"],[0.5,"cx","marmor11d"],[0.5,"cx","marmor11e"],[1,"cx","marmor11f"],[1,"cx","marmor11g"],[1,"cx","marmor11h"],[0.5,"cx","marmor1b"],[0.5,"cx","marmor1c"],[1,"cx","marmor2a"],[1,"cx","marmor2b"],[0.2,"cx","marmor2e"],[0.5,"cx","marmor2f"],[1,"cx","marmor2g"],[0.1,"cx","marmor2h"],[1,"cx","marmor3a"],[1,"cx","marmor3b"],[1,"cx","marmor3c"],[1,"cx","marmor3d"],[1,"cx","marmor3g"],[1,"cx","marmor4c"],[1,"cx","marmor4d"],[0.3333333333333333,"cx","marmor4e"],[1,"cx","marmor4g"],[0.8333333333333334,"cx","marmor4h"],[0.1,"cx","marmor5b"],[1,"cx","marmor5c"],[1,"cx","marmor5f"],[1,"cx","marmor5g"],[1,"cx","marmor5h"],[0.3333333333333333,"cx","marmor5e"],[1,"cx","marmor6g"],[1,"cx","marmor6h"],[1,"cx","marmor7a"],[1,"cx","marmor7b"],[1,"cx","marmor7c"],[1,"cx","marmor7d"],[1,"cx","marmor7e"],[1,"cx","marmor7f"],[1,"cx","marmor7g"],[1,"cx","marmor7h"],[1,"cx","marmor8a"],[1,"cx","marmor8b"],[1,"cx","marmor8c"],[1,"cx","marmor8d"],[1,"cx","marmor8e"],[1,"cx","marmor8f"],[1,"cx","marmor8g"],[1,"cx","marmor8h"],[0.3333333333333333,"cx","marmor9a"],[0.2,"cx","marmor9b"],[1,"cx","marmor9c"],[1,"cx","marmor9d"],[0.1,"cx","marmor9e"],[0.1111111111111111,"cx","marmor9f"],[0.08333333333333333,"cx","marmor9g"],[0.3333333333333333,"cx","marmor9h"],[1,"cx","sarmor1a"],[1,"cx","sarmor1c"],[1,"cx","sarmor1d"],[1,"cx","sarmor1e"],[1,"cx","sarmor1f"],[1,"cx","sarmor1g"],[1,"cx","sarmor2a"],[1,"cx","sarmor2b"],[1,"cx","sarmor2c"],[0.03125,"cx","mbody1a"],[0.25,"cx","mbody1b"],[0.125,"cx","mbody1c"],[1,"cx","mbody1d"],[0.2,"cx","mbody1e"],[1,"cx","mbody1f"],[0.3333333333333333,"cx","mbody1g"],[1,"cx","mbody1h"],[1,"cx","mbody2a"],[1,"cx","mbody2d"],[1,"cx","mbody2e"],[0.05,"cx","mbody2f"],[0.08333333333333333,"cx","mbody3a"],[0.0625,"cx","mbody3b"],[0.020833333333333332,"cx","mbody3d"],[0.013888888888888888,"cx","mbody3e"],[0.8333333333333334,"cx","mbody4a"],[0.2,"cx","mbody4e"],[1,"cx","mbody4g"],[1,"cx","mbody4d"],[0.1,"cx","mbody4h"],[0.1,"cx","mbody5a"],[0.1,"cx","mbody5c"],[0.16666666666666666,"cx","mbody5d"],[0.1,"cx","mbody6a"],[1,"cx","sbody1d"],[1,"cx","sbody1e"],[0.08333333333333333,"cxbundle","pinkb"],[0.025,"cxbundle","blackw"]],
    "cosmo1": [[1,"cxbundle","headroundbrown"],[1,"cxbundle","headroundred"],[1,"cxbundle","headroundgold"],[1,"cxbundle","headroundgreen"],[1,"cxbundle","headroundblue"],[1,"cxbundle","headroundslate"],[1,"cxbundle","headroundpale"],[1,"cx","makeup130"],[1,"cxbundle","headsoftwarm"],[1,"cxbundle","headsoftbrown"],[1,"cxbundle","headsoftgold"],[1,"cxbundle","headsoftred"],[1,"cx","nfmakeup11"],[1,"cxbundle","headsoftbrightgreen"],[1,"cxbundle","headsoftmuted"],[1,"cxbundle","headbeards"],[1,"cxbundle","headaliens"],[1,"cxbundle","headorcs"],[1,"cxbundle","headfins"],[1,"cxbundle","headelves"],[1,"cxbundle","headmice"],[1,"cxbundle","headwolves"],[1,"cxbundle","headyetis"],[1,"cxbundle","headbones"],[1,"cx","makeup120"],[1,"cx","cyclops0"],[1,"cx","eyehead0"],[1,"cx","mimichead0"],[1,"cx","slimehead0"],[1,"cx","lanternhead0"],[1,"cx","lavaglasshead0"],[1,"cx","stormhead0"]],
    "cosmo2": [[1,"cx","hairdo100"],[1,"cx","hairdo101"],[1,"cx","hairdo102"],[1,"cx","hairdo103"],[1,"cx","hairdo104"],[1,"cx","hairdo105"],[1,"cx","hairdo106"],[1,"cx","hairdo107"],[1,"cx","hairdo108"],[1,"cx","hairdo109"],[1,"cx","hairdo110"],[1,"cx","hairdo111"],[1,"cx","hairdo112"],[1,"cx","hairdo113"],[1,"cx","hairdo114"],[1,"cx","hairdo115"],[1,"cx","hairdo116"],[1,"cx","hairdo117"],[1,"cx","hairdo118"],[1,"cx","hairdo119"],[1,"cx","hairdo120"],[1,"cx","hairdo121"],[1,"cx","hairdo123"],[1,"cx","hairdo124"],[1,"cx","hairdo200"],[1,"cx","hairdo201"],[1,"cx","hairdo202"],[1,"cx","hairdo204"],[1,"cx","hairdo205"],[1,"cx","hairdo206"],[1,"cx","hairdo207"],[1,"cx","hairdo208"],[1,"cx","hairdo209"],[1,"cx","hairdo210"],[1,"cx","hairdo211"],[1,"cx","hairdo212"],[1,"cx","hairdo213"],[1,"cx","hairdo214"],[1,"cx","hairdo215"],[1,"cx","hairdo216"],[1,"cx","hairdo217"],[1,"cx","hairdo218"],[1,"cx","hairdo219"],[1,"cx","hairdo220"],[1,"cx","hairdo221"],[1,"cx","hairdo222"],[1,"cx","hairdo223"],[1,"cx","hairdo224"],[1,"cx","hairdo300"],[1,"cx","hairdo301"],[1,"cx","hairdo302"],[1,"cx","hairdo303"],[1,"cx","hairdo304"],[1,"cx","hairdo305"],[1,"cx","hairdo306"],[1,"cx","hairdo307"],[1,"cx","hairdo308"],[1,"cx","hairdo309"],[1,"cx","hairdo310"],[1,"cx","hairdo311"],[1,"cx","hairdo312"],[1,"cx","hairdo313"],[1,"cx","hairdo314"],[1,"cx","hairdo315"],[1,"cx","hairdo316"],[1,"cx","hairdo317"],[1,"cx","hairdo318"],[1,"cx","hairdo319"],[1,"cx","hairdo320"],[1,"cx","hairdo321"],[1,"cx","hairdo322"],[1,"cx","hairdo323"],[1,"cx","hairdo324"],[1,"cx","hairdo400"],[1,"cx","hairdo401"],[1,"cx","hairdo402"],[1,"cx","hairdo403"],[1,"cx","hairdo405"],[1,"cx","hairdo406"],[1,"cx","hairdo407"],[1,"cx","hairdo408"],[1,"cx","hairdo409"],[1,"cx","hairdo410"],[1,"cx","hairdo411"],[1,"cx","hairdo412"],[1,"cx","hairdo413"],[1,"cx","hairdo414"],[1,"cx","hairdo415"],[1,"cx","hairdo416"],[1,"cx","hairdo417"],[1,"cx","hairdo418"],[1,"cx","hairdo419"],[1,"cx","hairdo420"],[1,"cx","hairdo421"],[1,"cx","hairdo422"],[1,"cx","hairdo423"],[1,"cx","hairdo424"],[1,"cx","hairdo500"],[1,"cx","hairdo501"],[1,"cx","hairdo502"],[1,"cx","hairdo503"],[1,"cx","hairdo504"],[1,"cx","hairdo505"],[1,"cx","hairdo506"],[1,"cx","hairdo507"],[1,"cx","hairdo508"],[1,"cx","hairdo509"],[1,"cx","hairdo510"],[1,"cx","hairdo511"],[1,"cx","hairdo512"],[1,"cx","hairdo513"],[1,"cx","hairdo514"],[1,"cx","hairdo515"],[1,"cx","hairdo516"],[1,"cx","hairdo517"],[1,"cx","hairdo518"],[1,"cx","hairdo519"],[1,"cx","hairdo520"],[1,"cx","hairdo521"],[1,"cx","hairdo600"],[1,"cx","hairdo601"],[1,"cx","hairdo602"],[1,"cx","hairdo603"],[1,"cx","hairdo604"],[1,"cx","hairdo605"],[0.5,"cx","hairdo122"],[0.3333333333333333,"cx","hairdo404"],[0.1,"cx","hairdo203"]],
    "cosmo3": [[1,"cx","hat101"],[1,"cx","hat103"],[1,"cx","hat104"],[1,"cx","hat105"],[1,"cx","hat107"],[1,"cx","hat108"],[1,"cx","hat109"],[1,"cx","hat110"],[1,"cx","hat111"],[1,"cx","hat112"],[1,"cx","hat200"],[1,"cx","hat201"],[1,"cx","hat202"],[1,"cx","hat203"],[1,"cx","hat204"],[1,"cx","hat205"],[1,"cx","hat206"],[1,"cx","hat207"],[1,"cx","hat208"],[1,"cx","hat209"],[1,"cx","hat210"],[1,"cx","hat211"],[1,"cx","hat212"],[1,"cx","hat213"],[1,"cx","hat214"],[1,"cx","hat215"],[1,"cx","hat216"],[1,"cx","hat217"],[1,"cx","hat218"],[1,"cx","hat219"],[1,"cx","hat220"],[1,"cx","hat221"],[1,"cx","hat222"],[1,"cx","hat223"],[1,"cx","hat224"],[1,"cx","hat300"],[1,"cx","hat301"],[1,"cx","hat302"],[1,"cx","hat303"],[1,"cx","hat304"],[1,"cx","hat305"],[1,"cx","hat306"],[1,"cx","hat307"],[1,"cx","hat308"],[1,"cx","hat311"],[1,"cx","hat312"],[1,"cx","hat313"],[1,"cx","hat314"],[1,"cx","hat315"],[1,"cx","hat316"],[1,"cx","hat317"],[1,"cx","hat319"],[1,"cx","hat320"],[1,"cx","hat321"],[1,"cx","hat322"],[1,"cx","hat323"],[1,"cx","hat401"],[1,"cx","hat402"],[1,"cx","hat403"],[1,"cx","hat404"],[1,"cx","hat406"],[1,"cx","hat407"],[0.5,"cx","hat106"],[0.3333333333333333,"cx","hat310"],[0.2,"cx","hat102"],[0.125,"cx","hat318"],[0.1,"cx","hat113"],[0.08333333333333333,"cx","hat309"],[0.08333333333333333,"cx","hat400"],[0.08333333333333333,"cx","hat405"]],
    "cosmo4": [[1,"open","cosmo4_face"],[1,"open","cosmo4_chin"],[1,"open","cosmo4_makeup"],[1,"open","cosmo4_back"],[1,"open","cosmo4_tail"]],
    "cosmo4_face": [[1,"cx","bwglasses"],[1,"cx","face100"],[1,"cx","face101"],[1,"cx","face102"],[1,"cx","face103"],[1,"cx","face104"],[1,"cx","face105"],[1,"cx","face106"],[1,"cx","face107"],[1,"cx","face108"],[1,"cx","face109"],[1,"cx","face110"],[1,"cx","tortoise_g"]],
    "cosmo4_chin": [[1,"cx","beard100"],[1,"cx","beard101"],[1,"cx","beard102"],[1,"cx","beard103"],[1,"cx","beard104"],[1,"cx","beard105"],[1,"cx","beard106"],[1,"cx","beard107"],[1,"cx","beard108"],[1,"cx","beard109"],[1,"cx","beard110"],[1,"cx","beard111"],[1,"cx","beard113"],[1,"cx","beard114"],[1,"cx","mask100"],[1,"cx","mask101"],[1,"cx","mask102"],[1,"cx","mask103"]],
    "cosmo4_makeup": [[1,"cx","bbeyes"],[1,"cx","facemakeup00"],[1,"cx","facemakeup01"],[1,"cx","facemakeup03"],[1,"cx","facemakeup04"],[1,"cx","facemakeup05"],[1,"cx","facemakeup06"],[1,"cx","facemakeup07"]],
    "cosmo4_back": [[1,"cx","backpacks00"],[1,"cx","backpacks01"],[1,"cx","backpacks02"],[1,"cx","backpacks03"],[1,"cx","backpacks04"],[1,"cx","backpacks200"],[1,"cx","backpacks201"],[1,"cx","wings100"],[1,"cx","wings101"],[1,"cx","wings103"],[1,"cx","wings104"],[1,"cx","wings300"],[1,"cx","wings301"],[1,"cx","wings302"],[1,"cx","wings303"],[1,"cx","wings304"]],
    "cosmo4_tail": [[1,"cx","tail100"],[1,"cx","tail200"],[1,"cx","tail300"]],
    "cosmo5": [[0.1,"cx","halo"],[1,"cx","gravestonea"],[1,"cx","xgravestone0"],[1,"cx","xgravestone1"],[0.1,"cx","xgravestone2"],[1,"cx","xgravestone3"],[1,"cx","xgravestone4"],[0.2,"cx","fart"],[1,"cx","wiggle"],[1,"cx","headwiggle"],[1,"cx","joy"],[1,"cx","jump"],[0.1,"cx","superjump"],[1,"cx","highfive"],[1,"cx","boop"],[0.35,"cx","spotlight"],[0.5,"cx","pocketstorm"],[0.1,"cx","mirrordance"]],
    "anniversary_legacy": [[1,"open","thrash"],[0.4,"cake"],[0.2,"poker"],[1,"confetti"],[0.8,"partyhat"],[0.1,"gift0"],[0.1,"open","armorbox"],[0.05,"ftrinket"],[0.006,"scroll3"],[0.006,"mysterybox"],[0.002,"offering"],[0.0003,"luckbooster"]],
    "sixcake": [[14.399999999999999,"candleward"],[14.399999999999999,"paradequiver"],[13.44,"homecominghelm"],[13.44,"homecomingcoat"],[13.44,"homecomingcape"],[9.6,"guestbook"],[9.6,"reunionbow"],[7.68,"keepsakependant"],[1,"cx","aniv0"],[1,"cx","aniv1"],[1,"cx","aniv2"],[1,"cx","aniv3"]],
    "cave_parcel": [[50,"cave_amber",1],[22,"cave_amber",2],[10,"scroll1"],[5,"gem1"],[2,"cave_locktooth"],[1,"cave_mothsteps"],[5,"cave_tunnelaxe"],[5,"cave_reedscythe"]],
    "cave_rescue": [[60,"cave_amber",2],[20,"cave_amber",3],[10,"gem1"],[3,"cave_counterweight"],[2,"cave_mothsteps"],[5,"cave_tunnelaxe"]],
    "cave_boss": [[55,"cave_amber",3],[15,"cave_locktooth"],[12,"cave_counterweight"],[8,"cave_mothsteps"],[10,"cave_tunnelaxe"]],
    "cave_finish": [[45,"cave_amber",5],[15,"cave_locktooth"],[15,"cave_counterweight"],[10,"cave_mothsteps"],[5,"cave_loaded_die"],[10,"cave_tunnelaxe"]],
    "cave_darkmage": [[1,"cave_blackstaff"]],
    "cave_rogue_weapon": [[1,"cave_backstabber"]],
    "cave_farm": [[57,"cave_amber",1],[20,"cave_amber",2],[10,"scroll1"],[3,"cave_locktooth"],[2,"cave_mothsteps"],[4,"cave_tunnelaxe"],[4,"cave_reedscythe"]],
    "cave_finish_bonus": [[0.001,"cave_deepaxe"],[0.001,"cave_ambercoat"]],
  },
  mapMonsters: {
    "cave": [{"type":"bat","count":6},{"type":"bat","count":7},{"type":"bat","count":8},{"type":"bat","count":5},{"type":"bat","count":2},{"type":"mvampire","count":1}],
    "main": [{"type":"crab","count":8},{"type":"squig","count":6},{"type":"squigtoad","count":2},{"type":"tortoise","count":6},{"type":"frog","count":2},{"type":"crabx","count":5},{"type":"target","count":1},{"type":"target_a500","count":1},{"type":"target_a750","count":1},{"type":"target_r500","count":1},{"type":"target_r750","count":1},{"type":"target_ar900","count":1},{"type":"target_ar500red","count":1},{"type":"goo","count":9},{"type":"bee","count":4},{"type":"bee","count":3},{"type":"bee","count":5},{"type":"bee","count":3},{"type":"bee","count":2},{"type":"poisio","count":5},{"type":"croc","count":6},{"type":"armadillo","count":6},{"type":"snake","count":6},{"type":"bigbird","count":5},{"type":"spider","count":7},{"type":"scorpion","count":6},{"type":"phoenix","count":1},{"type":"greenfairy","count":1},{"type":"redfairy","count":1},{"type":"bluefairy","count":1},{"type":"puppy1","count":1},{"type":"puppy2","count":1},{"type":"puppy3","count":1},{"type":"puppy4","count":1},{"type":"kitty1","count":1},{"type":"kitty2","count":1},{"type":"kitty3","count":1},{"type":"kitty4","count":1},{"type":"hen","count":2},{"type":"rooster","count":1}],
    "mansion": [{"type":"rat","count":5},{"type":"rat","count":3},{"type":"rat","count":3},{"type":"rat","count":3},{"type":"rat","count":3},{"type":"rat","count":3},{"type":"rat","count":4}],
    "jail": [{"type":"jrat","count":3}],
    "cyberland": [{"type":"mechagnome","count":1},{"type":"mechagnome","count":1},{"type":"mechagnome","count":1},{"type":"mechagnome","count":1}],
    "woffice": [{"type":"grinch","count":1}],
    "winter_cave": [{"type":"bbpompom","count":6},{"type":"bbpompom","count":7}],
    "winter_cove": [{"type":"rimedjinn","count":4},{"type":"harpy","count":5},{"type":"rharpy","count":1}],
    "winterland": [{"type":"stompy","count":1},{"type":"wolf","count":7},{"type":"arcticbee","count":10},{"type":"wolfie","count":4},{"type":"wolfie","count":3},{"type":"boar","count":8},{"type":"iceroamer","count":5},{"type":"iceroamer","count":4}],
    "desertland": [{"type":"plantoid","count":4},{"type":"plantoid","count":4},{"type":"porcupine","count":8},{"type":"ent","count":3},{"type":"fireroamer","count":4},{"type":"fireroamer","count":2},{"type":"gscorpion","count":6},{"type":"bscorpion","count":1}],
    "halloween": [{"type":"osnake","count":2},{"type":"osnake","count":4},{"type":"snake","count":9},{"type":"greenjr","count":1},{"type":"minimush","count":8},{"type":"mrpumpkin","count":1},{"type":"xscorpion","count":6},{"type":"snake","count":6},{"type":"osnake","count":2},{"type":"tinyp","count":1},{"type":"ghost","count":5},{"type":"ghost","count":5},{"type":"fvampire","count":1},{"type":"ghost","count":9}],
    "spookytown": [{"type":"mummy","count":9},{"type":"booboo","count":5},{"type":"booboo","count":4},{"type":"stoneworm","count":4},{"type":"stoneworm","count":4},{"type":"mrgreen","count":1},{"type":"jr","count":1}],
    "tunnel": [{"type":"mole","count":8},{"type":"mole","count":7}],
    "level1": [{"type":"prat","count":5},{"type":"prat","count":5}],
    "level2n": [{"type":"pppompom","count":6},{"type":"pppompom","count":7}],
    "level2e": [{"type":"pinkgoblin","count":3}],
    "level2s": [{"type":"cgoo","count":8}],
    "level2w": [{"type":"oneeye","count":5}],
    "level3": [{"type":"mummy","count":3},{"type":"bbpompom","count":4}],
    "level4": [{"type":"cgoo","count":6},{"type":"mummy","count":3}],
    "ucliffs": [{"type":"kobold","count":2},{"type":"kobold","count":2}],
    "uhills": [{"type":"sparkbot","count":4},{"type":"targetron","count":4}],
    "mforest": [{"type":"bluefairy","count":1},{"type":"greenfairy","count":1},{"type":"redfairy","count":1},{"type":"dryad","count":6},{"type":"odino","count":7}],
  },
};
  const MAIL_ENDPOINT = "/pi-account/mail";
  const ACTIVITY_ENDPOINT = "/pi-monitor/activity";
  const LAYOUT_KEY = "pi-script-dashboard-layout-v2";
  const SAFE_KEY_PATTERN = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+){2,}$/;
  const HIDDEN_KEY_PATTERN = /(session|pass|token|secret|auth|ticket|cookie|credential)/i;
  const MERCHANT_SETTINGS_KEY = MERCHANT_NAME + ".MerchantConfigUI.settings";
  const MERCHANT_STATE_KEY = MERCHANT_NAME + ".MerchantEvents.stateV3";
  const MERCHANT_ACTIVITY_KEY = MERCHANT_NAME + ".MerchantActivityLog.entries";
  const MERCHANT_LOOT_KEY = MERCHANT_NAME + ".MerchantConfigUI.lootRules";
  const MERCHANT_LOOT_LEGACY_PREFIX = "cstore_droid_merchant_v3_loot_rules_v1_";
  const MERCHANT_SETTINGS_LEGACY_KEYS = ["cstore_droid_merchant_v3_settings_v1", "cstore_droid_merchant_v2_settings_v1"];
  const MERCHANT_PONTY_LOG_KEY = MERCHANT_NAME + ".MerchantPontyLog.entries";
  const MERCHANT_PONTY_EXPORT_TYPE = "adventureland-merchant-ponty-items";
  const MERCHANT_POSITIONS_KEY = MERCHANT_NAME + ".MerchantConfigUI.windowPositions";
  const MERCHANT_LIVE_ENDPOINT = "/pi-merchant/" + MERCHANT_NAME + "/dashboard";
  const MERCHANT_STAND_ENDPOINT = "/pi-merchant/" + MERCHANT_NAME + "/stand";
  const MERCHANT_MARKET_ENDPOINT = "/pi-merchant/" + MERCHANT_NAME + "/market";
  const MERCHANT_MARKET_TRENDS_KEY = "CaracAL.MarketTrends.v1";
  const MERCHANT_MARKET_TREND_SAMPLE_INTERVAL = 60 * 60 * 1000;
  const MERCHANT_SKILLS_ENDPOINT = "/pi-merchant/" + MERCHANT_NAME + "/skills";
  const MERCHANT_ACTION_ENDPOINT = "/pi-merchant/" + MERCHANT_NAME + "/action";
  const MERCHANT_LOOT_EXPORT_TYPE = "adventureland-merchant-loot-rules";
  const MERCHANT_HIDDEN_LOOT_ITEMS = new Set([
    "computer", "supercomputer", "tracker", "offering", "offeringp", "offeringgp",
    "hpot0", "hpot1", "mpot0", "mpot1", "elixirvit0", "hotchocolate",
    "scroll0", "scroll1", "scroll2", "cscroll0", "cscroll1", "cscroll2",
    "slice_strawberry", "slice_citrus", "slice_honey", "slice_mint", "slice_blueberry", "slice_nightberry",
    "sixcake", "anniversarygift", "gift0", "guestbook", "pendant", "stand0", "stand1",
  ]);
  const MERCHANT_GATHERING_TOOL_ITEMS = new Set(["rod", "goldrod", "slimerod", "pickaxe", "goldpickaxe"]);
  const MERCHANT_OPERATIONAL_LOOT_PANEL_ITEMS = new Set(["hpot0", "hpot1", "mpot0", "mpot1", "scroll0", "scroll1", "scroll2", "cscroll0", "cscroll1", "cscroll2"]);
  let chosenPlan = "";
  /** What the coordinator last wrote about the roles; its key has two parts, so entry() leaves it out. */
  function rolesRecord() { const saved = parseJson(activeSnapshot?.entries?.["CaracAL.LoneWolf"]); return isObject(saved) ? saved : null; }
  /** Who has which role, as the server last said it: { name, event, trio, leader, wolf }. `name` is set while somebody plays as a Lone Wolf. */
  function teamRoles() {
    const known = rolesRecord() || {}, alone = Boolean(window.CARACAL_TEAM?.loneWolf);
    return { name: known.name || null, event: known.event || null, trio: Array.isArray(known.trio) ? known.trio : alone ? [] : MEMBER_NAMES, leader: known.leader || (alone ? "" : LEADER_NAME), wolf: known.wolf || known.name || (alone ? LEADER_NAME : "") };
  }
  /** The role that is playing now. Settings belong to the role, so the same fighter can be a Lone Wolf and a member of the Trio. */
  function playingPlan() { const roles = teamRoles(); return roles.name ? roles.event ? "trio" : "wolf" : rolesRecord() || !window.CARACAL_TEAM?.loneWolf ? "trio" : "wolf"; }
  function huntPlan() { return chosenPlan || playingPlan(); }
  function planLeader(plan = huntPlan()) { const roles = teamRoles(); return (plan === "wolf" ? roles.wolf : roles.leader) || LEADER_NAME; }
  function planOwner(plan = huntPlan()) { return planLeader(plan) + (plan === "wolf" ? ".LoneWolf" : ".Trio"); }
  function planKey(plan = huntPlan()) { return plan === "wolf" ? planLeader(plan) + ".Trio.dashboardControlWolf" : MERCHANT_NAME + ".Trio.dashboardControl"; }
  function planIsLive(plan = huntPlan()) { return playingPlan() === plan && Date.now() - Number(stateFor(planLeader(plan)).updatedAt || 0) < 60000; }
  /** The settings of the chosen role: from its leader while it plays, else what it has saved. */
  function planState() {
    if (planIsLive()) return stateFor(planLeader());
    const before = planLeader() + (huntPlan() === "wolf" ? "_LoneWolf." : "."), saved = (key, was) => (entry(planOwner() + "." + key) || entry(before + (was || "Combat." + key)))?.value, options = saved("teamOptions", "Trio.sessionOptions");
    return { monsterMode: saved("monsterMode") || "auto", selectedMonster: saved("selectedMonster") || "", autoTargetGoal: saved("autoTargetGoal") || "exp", interruptBossTypes: saved("interruptBossTypes") || {},
      sessionOptions: isObject(options) ? options : huntPlan() === "trio" && !(playingPlan() === "wolf" && planLeader() === LEADER_NAME) ? stateFor(planLeader()).sessionOptions || {} : {}, updatedAt: 0 };
  }
  /** Saves settings for a role that is not playing. It uses them as soon as it does. */
  async function savePlan(panel, type, payload) {
    const owner = planOwner(), who = huntPlan() === "wolf" ? "The Lone Wolf" : "The Trio", set = {};
    if (type === "hunt") {
      const goal = /^auto_(.+)/.exec(payload.monsterMode || "")?.[1];
      set[owner + ".monsterMode"] = goal ? "auto" : payload.monsterMode;
      if (goal) set[owner + ".autoTargetGoal"] = goal; else set[owner + ".selectedMonster"] = payload.monsterMode;
      if (payload.interruptBossTypes) set[owner + ".interruptBossTypes"] = payload.interruptBossTypes;
    } else if (type === "options") {
      const before = recentTrioRequest()?.options || {}, options = { ...before, ...payload.options };
      ["classOptions", "characterOptions"].forEach((key) => { if (before[key] || payload.options[key]) options[key] = { ...before[key], ...payload.options[key] }; });
      set[planKey()] = { id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), type, options, requestedAt: Date.now(), source: "CaracAL+", waiting: true, ...(huntPlan() === "wolf" && { wolfOwner: planLeader() }) };
    } else { statusNode(panel, who + " is not playing now.", true); return null; }
    try {
      await writeEntries(set);
      statusNode(panel, "Saved. " + who + " uses this from the next time it plays.");
      return { id: "saved" };
    } catch (error) { statusNode(panel, error.message || "Could not save the settings.", true); return null; }
    finally { settingsDirty = false; }
  }
  /** Chooses whose settings the hunt and option windows show. */
  function planPicker(panel) {
    panel._planOwner = planOwner();
    const roles = teamRoles(), plan = huntPlan(), now = playingPlan(), bar = make("div", { class: "plan-bar", role: "group", "aria-label": "Whose settings" });
    [["trio", "⚔️ Trio", roles.trio.join(", ") || "Nobody chosen"], ["wolf", "🐺 Lone Wolf", roles.wolf || "Nobody chosen"]].forEach(([id, label, names]) => {
      const button = make("button", { type: "button", "aria-pressed": String(plan === id), disabled: id === "wolf" && !roles.wolf, "data-visitor-may": "" }, make("b", { text: label + (now === id ? " · playing" : "") }), make("small", { text: names }));
      button.addEventListener("click", () => {
        if (plan === id || unsavedIn(panel.dataset.piDashboardId) && !window.confirm("Show the other settings? Your unsaved changes here are lost.")) return;
        chosenPlan = id;
        forgetChanges(panel);
        document.querySelectorAll("." + WINDOW_CLASS).forEach((other) => { if (other === panel || other.querySelector(".plan-bar") && !unsavedIn(other.dataset.piDashboardId)) renderActive(other); });
        activeDashboard = panel.dataset.piDashboardId;
      });
      bar.append(button);
    });
    const edit = make("button", { type: "button", class: "plan-edit", title: "Choose who the Trio is and who the Lone Wolf is", text: "Edit team" });
    edit.addEventListener("click", () => window.caracalTeamRoles?.(dashboardWindowZIndex));
    const guide = make("button", { type: "button", class: "plan-edit plan-guide", title: "Who is logged in, what happens now and what comes next", text: "Guide", "data-visitor-may": "" });
    guide.addEventListener("click", () => window.caracalLoneWolf?.(dashboardWindowZIndex, "now"));
    bar.append(guide, edit);
    return bar;
  }
  const TRIO_RUNTIME_KEY = MERCHANT_NAME + ".TrioRuntime.runtime";
  const TRIO_RUNTIME_STATUS_KEY = MERCHANT_NAME + ".TrioRuntime.status";
  const TRIO_RUNTIME_CONTROL_KEY = MERCHANT_NAME + ".TrioRuntime.controlRequest";
  const TRIO_INVENTORY_CONTROL_KEY = MERCHANT_NAME + ".MerchantTrioUI.inventoryControlRequest";
  const TRIO_WINDOW_SCALE_KEY = MERCHANT_NAME + ".MerchantTrioUI.windowScale";
  const TRIO_WATCHDOG_STATE_KEY = MERCHANT_NAME + ".TrioRuntime.watchdogState";
  const TRIO_WATCHDOG_LOG_KEY = MERCHANT_NAME + ".TrioRuntime.watchdogLog";
  const MERCHANT_SETTINGS_APPLY_KEY = MERCHANT_NAME + ".CaracAL.settingsApplyRequest";
  const MAX_STATE_AGE = 60000;
  const SPRITE_ORIGIN = "https://adventure.land";
  const CLASS_BADGES = { warrior: ["WAR", "#ff6666"], priest: ["CLR", "#66dd66"], ranger: ["RNG", "#66aaff"], rogue: ["ROG", "#e8b65a"], mage: ["MAG", "#c58cff"], paladin: ["PAL", "#ffd27a"], merchant: ["MCH", "#e8bb55"] };
  const teamMember = (name, ctype) => { const [role, color] = CLASS_BADGES[ctype] || ["", "#c58cff"]; return { name, role, color, ctype }; };
  const TRIO = MEMBER_NAMES.map((name) => teamMember(name, MEMBER_CLASSES[name]));
  const TEAM = [...TRIO, ...(MERCHANT_NAME === "no-merchant" ? [] : [teamMember(MERCHANT_NAME, "merchant")])];
  /** Takes over the team the page now has and draws the open windows again; one with unsaved changes stays as it is. */
  function newTeam() {
    ({ leader: LEADER_NAME = "no-leader", members: MEMBER_NAMES = [], classes: MEMBER_CLASSES = {} } = window.CARACAL_TEAM || {});
    TEAM.splice(0, TRIO.length, ...MEMBER_NAMES.map((name) => teamMember(name, MEMBER_CLASSES[name])));
    TRIO.splice(0, TRIO.length, ...TEAM.slice(0, MEMBER_NAMES.length));
    if (!merchantDeliverState.selectedKeys.size) merchantDeliverState.targetChar = LEADER_NAME;
    document.querySelectorAll("." + WINDOW_CLASS).forEach((panel) => { if (!unsavedIn(panel.dataset.piDashboardId)) void loadAndRender(panel); });
  }

  const TRIO_HUNT_ACTIVITY_GROUPS = [
    { title: "Cave, Events & Monster Hunts", fields: [
      { key: "dailyCave", label: "Run the daily cave (Cave of Many Dreams)", type: "boolean" },
      { key: "joinLiveEvents", label: "Join live events (Snowman, A/B Testing etc.)", type: "boolean" },
      { key: "grinchHop", label: "Hop servers for the Grinch (needs Grinch ticked)", type: "boolean" },
      { key: "bossPvpServers", label: "Bosses on PvP servers too (players can kill you there)", type: "boolean" },
      { key: "witchCipher", label: "Witch's Cipher first (gathers its ingredients before hunts)", type: "boolean" },
      { key: "monsterHuntsEnabled", label: "Take Daisy's Monster Hunts", type: "boolean" },
      { key: "monsterHuntMaxMs", label: "Longest hunt to attempt", min: 5, max: 28, step: 1, factor: 60000, unit: "min" },
    ]},
  ];
  const TRIO_WARRIOR_OPTION_GROUPS = [
    { title: "Warrior Pull & Tanking", tab: "Tanking", fields: [
      { key: "minimumPullHpRatio", label: "Warrior HP needed for a new pull", min: 25, max: 100, step: 1, factor: 0.01, unit: "%" },
      { key: "pullPressureVeto", label: "Pause extra pulls under sustained damage", type: "boolean" },
      { key: "enableWarcry", label: "Use Warcry", type: "boolean" },
    ]},
  ];
  const TRIO_PRIEST_OPTION_GROUPS = [
    { title: "Priest Healing & Support", tab: "Healing", fields: [
      { key: "healBelow", label: "Priest heals below", min: 1, max: 100, step: 1, factor: 0.01, unit: "%" },
      { key: "priestHealingReserveMp", label: "MP reserved for healing", min: 0, max: 100000, step: 50, integer: true },
      { key: "allowPriestAbsorb", label: "Allow Priest to absorb aggro", type: "boolean" },
      { key: "enablePriestRevive", label: "Allow Priest to revive allies", type: "boolean" },
    ]},
  ];
  const TRIO_RANGER_OPTION_GROUPS = [];
  const TRIO_PER_CLASS_OPTION_GROUPS = [
    { title: "Weapon swaps · highest level carried", tab: "Weapons", fields: [
      { key: "warriorSwap", label: "Automatic weapon swaps", classes: ["warrior"], type: "boolean" },
      { key: "farmMain", label: "Farm · main hand", classes: ["warrior"], type: "weapon" },
      { key: "farmOff", label: "Farm · off hand", classes: ["warrior"], type: "weapon" },
      { key: "bossMain", label: "Boss · main hand", classes: ["warrior"], type: "weapon" },
      { key: "bossOff", label: "Boss · off hand", classes: ["warrior"], type: "weapon" },
      { key: "swapCleave", label: "Swap to axe or scythe for Cleave", classes: ["warrior"], type: "boolean" },
      { key: "swapStomp", label: "Swap to Basher for Stomp", classes: ["warrior"], type: "boolean" },
      { key: "swapStompHp", label: "Stomp below party HP (%)", classes: ["warrior"], min: 1, max: 100, factor: 0.01 },
      { key: "swapSugar", label: "Swap for Sugar Rush", classes: ["warrior"], type: "boolean" },
    ]},
    { title: "Combat", fields: [
      { key: "kiteEnabled", label: "Enable kiting", classes: ["mage","priest","ranger"], type: "boolean" },
      { key: "kiteRadius", label: "Orbit distance (% of range)", classes: ["mage","priest","ranger"], min: 20, max: 90, step: 1, factor: 0.01 },
      { key: "useCleave", label: "Use Cleave", classes: ["warrior"], type: "boolean" },
      { key: "useStomp", label: "Use Stomp", classes: ["warrior"], type: "boolean" },
      { key: "cleaveMp", label: "Cleave above MP (%)", classes: ["warrior"], min: 0, max: 100, step: 1, factor: 0.01 },
      { key: "useAgitate", label: "Use Agitate to gather packs", classes: ["warrior"], type: "boolean" },
      { key: "useDarkBlessing", label: "Use Dark Blessing", classes: ["priest"], type: "boolean" },
      { key: "useCurse", label: "Use Curse", classes: ["priest"], type: "boolean" },
      { key: "useHuntersMark", label: "Use Hunter’s Mark", classes: ["ranger"], type: "boolean" },
      { key: "useSupershot", label: "Use Supershot", classes: ["ranger"], type: "boolean" },
      { key: "usePiercingShot", label: "Piercing Shot when stronger", classes: ["ranger"], type: "boolean" },
      { key: "useThreeShot", label: "Use 3-Shot", classes: ["ranger"], type: "boolean" },
      { key: "useFiveShot", label: "Use 5-Shot", classes: ["ranger"], type: "boolean" },
      { key: "useEnergize", label: "Use Energize", classes: ["mage"], type: "boolean" },
      { key: "useNeedle", label: "Arcane Needle when stronger", classes: ["mage"], type: "boolean" },
      { key: "burstMana", label: "Controlled Burst MP (0 off)", classes: ["mage"], min: 0, max: 5000, step: 1, integer: true },
      { key: "burstFloor", label: "Burst MP reserve (%)", classes: ["mage"], min: 10, max: 100, step: 1, factor: 0.01 },
      { key: "useMentalBurst", label: "Use Mental Burst", classes: ["rogue"], type: "boolean" },
      { key: "useQuickSkill", label: "Use Quick Stab or Quick Punch", classes: ["rogue"], type: "boolean" },
      { key: "quickMp", label: "Quick skills above MP (%)", classes: ["rogue"], min: 0, max: 100, step: 1, factor: 0.01 },
      { key: "useFan", label: "Use Fan of Knives (from level 65, needs a Knife Belt)", classes: ["rogue"], type: "boolean" },
      { key: "allowMultiTargetSkills", label: "Allow multi-target attacks", type: "boolean" },
    ]},
    { title: "Potions and retreat", tab: "Potions", fields: [
      { key: "potionHpBelow", label: "Use HP potion below", min: 1, max: 100, step: 1, factor: 0.01, unit: "%" },
      { key: "potionMpBelow", label: "Use MP potion below", min: 80, max: 100, step: 1, factor: 0.01, unit: "%" },
      { key: "retreatBelow", label: "Retreat below HP", min: 1, max: 100, step: 1, factor: 0.01, unit: "%" },
      { key: "strongHealth", label: "Use large HP potions (400 HP, 100 gold each)", type: "boolean" },
      { key: "strongMana", label: "Use large MP potions (500 MP, 100 gold each)", type: "boolean" },
      { key: "elixir", label: "Elixir", type: "weapon", choices: [["hotchocolate", "Hot Chocolate (defense)"], ["elixirluck", "Liquid Luck (+16 luck, 240K / 12 h)"], ["pumpkinspice", "Pumpkin Spice Latte (from the bank)"], ["cipherdraught", "Cipher Draught (from the bank)"]] },
    ]},
    { title: "Tome of Protection", tab: "Tomes", fields: [
      { key: "useTomes", label: "Carry Tomes of Protection", type: "boolean" },
      { key: "xpTomeTarget", label: "Tomes to carry (3.2M each)", min: 0, max: 5, step: 1, integer: true },
    ]},
    { title: "Party and maintenance", tab: "Maintenance", fields: [
      { key: "autoJoinWarriorServer", label: "Auto-join leader server", type: "boolean" },
      { key: "maintenanceGoldReserve", label: "Gold reserve", min: 0, max: 1000000000000, step: 1000, integer: true },
      { key: "sellJunkDuringMaintenance", label: "Sell junk during maintenance", type: "boolean" },
      { key: "junkSellMinValue", label: "Minimum junk value", min: 0, max: 1000000000, step: 1, integer: true },
    ]},
  ];
  const TRIO_BOOSTERS = [["xpBooster", "XP", "xpbooster"], ["luckBooster", "Luck", "luckbooster"], ["goldBooster", "Gold", "goldbooster"]];
  const TRIO_PER_CLASS_KEYS = TRIO_PER_CLASS_OPTION_GROUPS.flatMap((group) => group.fields.map((field) => field.key)).concat(TRIO_BOOSTERS.map(([key]) => key));
  const TRIO_SESSION_OPTION_GROUPS = [
    { title: "Training and safety", tab: "Training", fields: [
      { key: "maxQuickKillSeconds", label: "Maximum kill time", min: 0.1, max: 600, step: 0.5, unit: "sec" },
      { key: "minimumCombatMembers", label: "Members needed to fight", min: 1, max: 3, step: 1, integer: true },
    ]},
    { title: "Courier and restocking", tab: "Courier", fields: [
      { key: "courierEnabled", label: "Use merchant courier", type: "boolean" },
      { key: "autoEquipCourierUpgrades", label: "Equip clear merchant upgrades", type: "boolean" },
      { key: "potionRestockAt", label: "Restock at or below", min: 0, max: 9999, step: 1, integer: true },
      { key: "potionTarget", label: "Restock both up to", min: 0, max: 9999, step: 1, integer: true },
      { key: "vitalityElixirRestockAt", label: "Vitality elixir restock below", min: 0, max: 9999, step: 1, integer: true },
      { key: "vitalityElixirTarget", label: "Vitality elixir stock target", min: 0, max: 9999, step: 1, integer: true },
      { key: "courierCriticalPotionCount", label: "Self-restock at or below", min: 0, max: 500, step: 1, integer: true },
      { key: "courierTopOffTolerance", label: "Minimum courier restock batch", min: 500, max: 5000, step: 100, integer: true, unit: "pots" },
    ]},
  ];
  const TRIO_OPTION_GROUPS = [
    ...TRIO_SESSION_OPTION_GROUPS,
    ...TRIO_WARRIOR_OPTION_GROUPS,
    ...TRIO_PRIEST_OPTION_GROUPS,
    ...TRIO_RANGER_OPTION_GROUPS,
    ...TRIO_HUNT_ACTIVITY_GROUPS,
  ];
  const TRIO_CLASS_DEFAULTS = { rogue: { strongMana: true, elixir: "elixirluck" } };
  const TRIO_DEFAULTS = {
    warriorSwap: false,
    farmMain: "original",
    farmOff: "original",
    bossMain: "original",
    bossOff: "original",
    swapCleave: true,
    swapStomp: true,
    swapStompHp: 0.4,
    swapSugar: false,
    kiteEnabled: false,
    kiteRadius: 0.4,
    useCleave: true,
    useStomp: true,
    cleaveMp: 0.4,
    useAgitate: true,
    useDarkBlessing: true,
    useCurse: true,
    useHuntersMark: true,
    useSupershot: true,
    usePiercingShot: true,
    useThreeShot: true,
    useFiveShot: true,
    useEnergize: true,
    useNeedle: true,
    burstMana: 300,
    burstFloor: 0.7,
    useMentalBurst: true,
    useQuickSkill: true,
    quickMp: 0.65,
    useFan: true, strongHealth: false, strongMana: false, elixir: "hotchocolate",
    preferredKillSeconds: 2.5, maxQuickKillSeconds: 45,
    minimumKillsBeforePromotion: 5, maximumProgressionHpMultiplier: 8, requiredReadyMembers: 3,
    minimumCombatMembers: 2, allowMultiTargetSkills: false, pullPressureVeto: false,
    joinLiveEvents: true, grinchHop: true, bossPvpServers: false, witchCipher: true, dailyCave: true, enableWarcry: true, enablePriestRevive: true, minimumPullHpRatio: 0.70,
    healBelow: 0.90, priestHealingReserveMp: 400, allowPriestAbsorb: false,
    potionHpBelow: 0.95, potionMpBelow: 0.80, retreatBelow: 0.22,
    potionRestockAt: 1500, potionTarget: 5000,
    vitalityElixirRestockAt: 10, vitalityElixirTarget: 10, useTomes: true, xpTomeTarget: 1,
    courierEnabled: true, autoEquipCourierUpgrades: true,
    courierCriticalPotionCount: 10, courierTopOffTolerance: 500,
    xpBooster: false, luckBooster: false, goldBooster: false, autoJoinWarriorServer: true, maintenanceGoldReserve: 50000,
    sellJunkDuringMaintenance: true, junkSellMinValue: 1,
    monsterHuntsEnabled: false, monsterHuntMaxMs: 1320000,
  };
  const EDITABLE_DASHBOARDS = new Set([
    "merchant-config", "merchant-settings", "merchant-route", "merchant-loot", "merchant-upgrade",
    "merchant-ponty", "merchant-anniversary", "merchant-deliver", "merchant-craft", "merchant-stand", "trio-options", "trio-warrior-options", "trio-priest-options",
    "trio-ranger-options", "trio-rogue-options", "trio-mage-options", "trio-hunt", "trio-log", "trio-runtime", "script-storage", "trio-ai", "trio-xp-planner",
  ]);
  const STATIC_DASHBOARDS = new Set(["catalog", "bestiary", "gear-tiers", "alts", "drop-calculator"]);
  let dashboardWindowSequence = 0;
  let dashboardWindowZIndex = 2147483000;
  let activeDashboard = null;
  let activeSnapshot = null;
  const refreshTimers = new Map();
  let pollTimer, polling = false;
  let settingsDirty = false;
  const dirtyWindows = new Set();
  /** Whether this window has changes that are not saved. Changes in one window do not hold up the others. */
  const unsavedIn = (id) => settingsDirty && (!dirtyWindows.size || dirtyWindows.has(id));
  window.caracalUnsaved = unsavedIn;
  ["input", "change", "click"].forEach((name) => document.addEventListener(name, (event) => {
    const id = event.target?.closest?.("." + WINDOW_CLASS)?.dataset.piDashboardId || "";
    window.setTimeout(() => {
      if (!settingsDirty) dirtyWindows.clear();
      else if (id && id !== "merchant-stand" && (!dirtyWindows.size || name !== "click")) dirtyWindows.add(id);
    });
  }, true));
  let trioInventoryScale = 0.7;
  let storageEditorKey = "";
  let trioGameData = { version: null, monsters: [], bestiary: [], items: [], dropInfo: [], skills: [], classes: [], bossTiers: [] };
  let trioGameDataPromise = null;
  let merchantLiveState = null;
  let merchantStandState = null;
  let merchantMarketState = null;
  let merchantMarketTrendItemLimit = 60;
  let merchantMarketTrends = null;
  let merchantMarketTrendsDirty = false;
  let merchantMarketTrendsRevision = 0;
  let merchantMarketTrendsLastAttemptAt = 0;
  let merchantMarketTrendsSaveError = "";
  let merchantMarketTrendsSavePromise = null;
  let merchantSkillsState = null;
  let mailState = { messages: [], count: 0, updatedAt: null, error: null };
  let activityState = { characters: {}, updatedAt: 0 };
  let merchantActivityFilter = "all";
  let merchantActivityCharacter = "all";
  let merchantActivitySearch = "";
  let merchantLootTab = "all";
  let merchantLootDraft = {};
  let merchantPontySearch = "";
  let merchantPontyDraft = null;
  let merchantPontyShow = "all";
  let merchantPontyDraftScanAll = false;
  let merchantPontyDraftLimits = { dayLimit: 0, keepGold: 0, sweepMinutes: 15 };
  let trioHuntSubView = "quick";
  /** Early, mid and end game sets: single target first, then AOE where the class has its own. "-" is an empty slot. */
  function gearTierGuide() { return {
    mage: {
      tiers: [
        ["intearring+1 helmet+6 intearring+1 intamulet+2 firestaff+5 coat+6 wbook0+2 cape+4 intring+2 pants+6 intring+2 cave_loaded_die+0 intbelt+1 shoes+6 gloves+6 pumpkinspice"],
        ["moonshardearring+2 mmhat+7 moonshardearring+2 intamulet+4 firestaff+9 coat+9 wbook0+4 ecape+7 cring+3 starkillers+5 cring+3 cave_loaded_die+2 intbelt+4 wingedboots+9 supermittens+5 pumpkinspice",
          "moonshardearring+2 mmhat+7 moonshardearring+2 intamulet+4 sparkstaff+7 coat+9 - ecape+7 cring+3 starkillers+5 cring+3 cave_loaded_die+2 intbelt+4 wingedboots+9 supermittens+5 pumpkinspice"],
        ["moonshardearring+4 mmhat+9 moonshardearring+4 intamulet+5 firestaff+10 coat+10 wbook0+5 ecape+9 cring+5 starkillers+9 cring+5 cave_loaded_die+3 intbelt+5 wingedboots+10 supermittens+9 pumpkinspice"],
      ],
      swaps: "gstaff froststaff harbringer wblade exoarm guestbook scribeorb intearring frostfang stillwaterlens harpyecho jacko glacierseal zapper mittens tshirt9 vcape",
      scores: [5, 8, 0, 0, 4, 8, 9, 8, 7, 5],
    },
    paladin: {
      tiers: [
        ["strearring+1 helmet+6 strearring+1 stramulet+2 mace+7 coat+6 wshield+6 cape+4 strring+2 pants+6 strring+2 cave_loaded_die+0 strbelt+1 shoes+6 gloves+6 pumpkinspice"],
        ["cearring+3 fury+4 cearring+3 keepsakependant maceofthedead+9 cdragon cave_counterweight+7 ecape+7 emberseal+3 pants+9 emberseal+3 cave_loaded_die+2 strbelt+4 wingedboots+9 supermittens+5 pumpkinspice",
          "cearring+3 fury+4 cearring+3 keepsakependant ololipop+9 cdragon exoarm+1 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 strbelt+4 wingedboots+9 supermittens+5 pumpkinspice"],
        ["cearring+5 fury+9 cearring+5 mpxamulet+1 concordmace+9 tshirt9+5 cave_counterweight+9 ecape+9 emberseal+4 pants+10 emberseal+4 cave_loaded_die+3 strbelt+5 wingedboots+10 mpxgloves+7 pumpkinspice",
          "cearring+5 fury+9 cearring+5 mpxamulet+1 vhammer+9 tshirt9+5 exoarm+3 ecape+7 suckerpunch+2 pants+10 suckerpunch+2 cave_loaded_die+2 strbelt+5 wingedboots+10 supermittens+9 pumpkinspice"],
      ],
      swaps: "mittens vcape frostfang hammer vring",
      scores: [4, 6, 4, 0, 6, 4, 5, 2, 8, 10],
    },
    priest: {
      tiers: [
        ["intearring+1 wcap+5 intearring+1 intamulet+2 firestaff+5 wattire+5 wshield+6 cape+4 intring+2 wbreeches+5 intring+2 rabbitsfoot+0 intbelt+1 wshoes+5 wgloves+5 elixirluck"],
        ["cearring+3 hhelmet+6 cearring+3 intamulet+4 lmace+6 harmor+6 mshield+6 gcape+7 cring+3 starkillers+5 cring+3 rabbitsfoot+2 intbelt+4 wingedboots+8 supermittens+5 elixirluck"],
        ["cearring+5 xhelmet+8 cearring+5 mpxamulet+1 lmace+9 vattire+8 mshield+9 covemantle+8 zapper+1 starkillers+9 zapper+1 rabbitsfoot+3 sbelt+2 wingedboots+10 mpxgloves+7 elixirluck"],
      ],
      swaps: "djinncrown tshirt88 frankypants xpants t2intamulet t2stramulet pmace staff froststaff ringhs ringofluck glacierseal wbookhs wbook0 cave_counterweight bcape gcape mearring cloverstud stillwaterlens jacko",
      scores: [3, 0, 10, 10, 10, 2, 8, 8, 5, 4],
    },
    ranger: {
      tiers: [
        ["dexearring+1 helmet+6 dexearring+1 dexamulet+2 firebow+5 coat+6 quiver+5 cape+4 dexring+2 pants+6 dexring+2 cave_loaded_die+0 dexbelt+1 shoes+6 gloves+6 pumpkinspice"],
        ["dexearring+4 fury+5 dexearring+4 dexamulet+4 firebow+9 coat+9 t2quiver+7 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 dexbelt+4 wingedboots+9 supermittens+5 pumpkinspice",
          "dexearring+4 fury+5 dexearring+4 dexamulet+4 pouchbow+9 coat+9 alloyquiver+7 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 dexbelt+4 wingedboots+9 supermittens+5 pumpkinspice"],
        ["dexearring+5 fury+9 dexearring+5 dexamulet+5 firebow+10 coat+10 t2quiver+9 ecape+9 suckerpunch+2 pants+10 suckerpunch+2 cave_loaded_die+3 dexbelt+5 wingedboots+10 supermittens+9 pumpkinspice",
          "dexearring+5 fury+9 dexearring+5 dexamulet+5 pouchbow+10 coat+10 alloyquiver+9 ecape+9 suckerpunch+2 pants+10 suckerpunch+2 cave_loaded_die+3 dexbelt+5 wingedboots+10 supermittens+9 pumpkinspice"],
      ],
      swaps: "tshirt9 vcape mpxgloves frostfang molesteeth amuletofm paleclaw canopener windbelt",
      scores: [6, 8, 5, 3, 3, 4, 4, 10, 9, 9],
    },
    rogue: {
      tiers: [
        ["dexearring+1 helmet+6 dexearring+1 dexamulet+2 cclaw+6 coat+6 cclaw+6 cape+4 dexring+2 pants+6 dexring+2 cave_loaded_die+0 dexbelt+1 shoes+6 gloves+6 pumpkinspice"],
        ["dexearring+4 fury+4 dexearring+4 gloampendant+2 daggerofthedead+9 coat+9 daggerofthedead+9 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 knifebelt wingedboots+9 supermittens+5 pumpkinspice"],
        ["dexearring+5 fury+9 dexearring+5 mpxamulet+1 vdagger+9 tshirt9+7 vdagger+9 ecape+9 suckerpunch+2 fallen+8 suckerpunch+2 cave_loaded_die+3 knifebelt wingedboots+10 mpxgloves+7 pumpkinspice"],
      ],
      swaps: "duskweavehood vcape mpxbelt canopener cave_backstabber rapier snowflakes firestars molesteeth frostfang paleclaw bfangamulet",
      scores: [10, 4, 1, 0, 5, 5, 5, 6, 8, 8],
      note: "Only worth it with several Rogues, or one that is really well geared.",
    },
    warrior: {
      tiers: [
        ["strearring+1 helmet+6 strearring+1 stramulet+2 fireblade+5 coat+6 fireblade+5 cape+4 strring+2 pants+6 strring+2 cave_loaded_die+0 strbelt+1 shoes+6 gloves+6 pumpkinspice"],
        ["strearring+4 fury+4 strearring+4 stramulet+4 fireblade+9 coat+9 fireblade+9 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 strbelt+4 wingedboots+8 supermittens+5 pumpkinspice",
          "strearring+4 fury+4 strearring+4 stramulet+4 vhammer+7 coat+9 ololipop+9 ecape+7 suckerpunch+1 pants+9 suckerpunch+1 cave_loaded_die+2 strbelt+4 wingedboots+9 supermittens+5 pumpkinspice"],
        ["cearring+5 fury+9 cearring+5 stramulet+5 fireblade+10 coat+10 fireblade+10 ecape+9 suckerpunch+2 fallen+8 suckerpunch+2 cave_loaded_die+3 strbelt+5 wingedboots+10 supermittens+9 pumpkinspice",
          "cearring+5 fury+9 cearring+5 stramulet+5 vhammer+9 coat+10 ololipop+10 ecape+9 suckerpunch+2 fallen+8 suckerpunch+2 cave_loaded_die+3 strbelt+5 wingedboots+10 supermittens+9 pumpkinspice"],
      ],
      swaps: "bataxe cave_tunnelaxe cave_reedscythe cave_deepaxe glolipop tshirt9 tshirt7 emberseal canopener frostfang molesteeth paleclaw bfangamulet snring",
      scores: [10, 10, 1, 0, 8, 6, 7, 3, 2, 3],
      note: "For groups: Vampiric Hammer with a Lolipop Mace. For one target: two Fiery Blades. Great at both.",
    },
  }; }
  const GEAR_TIER_GUIDE = gearTierGuide();
  /** AOE sets for the tiers in which the guide has none. They are our own; where even these are missing, the single target set is the AOE set too. */
  function aoeTierExtras() { return {
    mage: ["intearring+1 helmet+6 intearring+1 intamulet+2 sparkstaff+5 coat+6 - cape+4 intring+2 pants+6 intring+2 cave_loaded_die+0 intbelt+1 shoes+6 gloves+6 pumpkinspice", null, "moonshardearring+4 mmhat+9 moonshardearring+4 intamulet+5 sparkstaff+9 coat+10 - ecape+9 cring+5 starkillers+9 cring+5 cave_loaded_die+3 intbelt+5 wingedboots+10 supermittens+9 pumpkinspice"],
    paladin: ["strearring+1 helmet+6 strearring+1 stramulet+2 ololipop+6 coat+6 wshield+6 cape+4 strring+2 pants+6 strring+2 cave_loaded_die+0 strbelt+1 shoes+6 gloves+6 pumpkinspice", null, null],
    ranger: ["dexearring+1 helmet+6 dexearring+1 dexamulet+2 pouchbow+5 coat+6 quiver+5 cape+4 dexring+2 pants+6 dexring+2 cave_loaded_die+0 dexbelt+1 shoes+6 gloves+6 pumpkinspice", null, null],
    rogue: ["dexearring+1 helmet+6 dexearring+1 dexamulet+2 cclaw+6 coat+6 cclaw+6 cape+4 dexring+2 pants+6 dexring+2 cave_loaded_die+0 knifebelt shoes+6 gloves+6 pumpkinspice", null, null],
    warrior: ["strearring+1 helmet+6 strearring+1 stramulet+2 ololipop+6 coat+6 ololipop+6 cape+4 strring+2 pants+6 strring+2 cave_loaded_die+0 strbelt+1 shoes+6 gloves+6 pumpkinspice", null, null],
  }; }
  const AOE_TIER_EXTRAS = aoeTierExtras();
  /** Travel sets, low to high: only pieces that add speed themselves, because they are carried in the bag. Every other slot stays as it is. The gains are the speed the whole set adds, after what a weapon or shield costs the class. */
  function speedTierGuide() { return {
    merchant: {
      tiers: [
        ["- - - - broom+7 tshirt4+0 - horsecape+0 - wbreeches+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 broom+8 tshirt4+7 - angelwings+8 - wbreeches+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 broom+9 tshirt4+9 - angelwings+10 - wbreeches+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [28, 44, 63],
      swaps: "vstaff mcboots cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "Keep the off hand as it is: nothing for it is faster. Close the stand before walking. Courage (level 70) adds 25 speed for 10 seconds.",
    },
    mage: {
      tiers: [
        ["- - - - broom+7 tshirt4+0 - horsecape+0 - wbreeches+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 broom+8 tshirt4+7 - angelwings+8 - wbreeches+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 broom+9 tshirt4+9 - angelwings+10 - wbreeches+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [28, 44, 63],
      swaps: "vstaff starcloak cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "Blink beats any gear on the same map.",
    },
    priest: {
      tiers: [
        ["- - - - broom+7 tshirt4+0 - horsecape+0 - wbreeches+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 broom+8 tshirt4+7 - angelwings+8 - wbreeches+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 broom+9 tshirt4+9 - angelwings+10 - wbreeches+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [28, 44, 63],
      swaps: "vstaff starcloak cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "The broom replaces a staff, which costs 4 speed.",
    },
    warrior: {
      tiers: [
        ["- - - - - tshirt4+0 - horsecape+0 - wbreeches+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 - tshirt4+7 xshield+0 angelwings+8 - wbreeches+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 - tshirt4+9 xshield+0 angelwings+10 - fallen+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [23, 40, 59],
      swaps: "rimeboots frankypants cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "No weapon adds speed. Swords cost 5 each, maces 4: with both hands free, or Shield X in the off hand, he is faster still. Charge adds 30 for 3 seconds.",
    },
    rogue: {
      tiers: [
        ["- - - - - tshirt4+0 - horsecape+0 - reedpants+0 - - lbelt+2 wingedboots+7 softstepgloves+5 -"],
        ["- - - jinglebell+0 - tshirt4+7 - angelwings+8 - reedpants+0 - ftrinket+0 lbelt+3 wingedboots+8 softstepgloves+7 -"],
        ["- horsemanpumpkin+0 - jinglebell+0 - tshirt4+9 - angelwings+10 - fallen+0 - ftrinket+4 lbelt+5 xboots+9 softstepgloves+9 -"],
      ],
      gains: [27, 42, 61],
      swaps: "bogwalkers cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "Daggers, claws and throwing stars cost no speed, so he keeps his own. Swiftness gives everybody 7 speed for 45 minutes.",
    },
    ranger: {
      tiers: [
        ["- - - - - tshirt4+0 - horsecape+0 - reedpants+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 - tshirt4+7 - angelwings+8 - reedpants+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 - tshirt4+9 - angelwings+10 - reedpants+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [24, 38, 55],
      swaps: "bogwalkers cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "Every bow costs 3 speed: taking it off for the way is worth as much as a belt.",
    },
    paladin: {
      tiers: [
        ["- - - - - tshirt4+0 - horsecape+0 - wbreeches+0 - - lbelt+2 wingedboots+7 - -"],
        ["- - - jinglebell+0 - tshirt4+7 xshield+0 angelwings+8 - wbreeches+0 - ftrinket+0 lbelt+3 wingedboots+8 - -"],
        ["- horsemanpumpkin+0 - jinglebell+0 - tshirt4+9 xshield+0 angelwings+10 - wbreeches+0 - ftrinket+4 lbelt+5 xboots+9 - -"],
      ],
      gains: [23, 39, 56],
      swaps: "rimeboots frankypants cipherdraught candleboots vboots hboots cave_mothsteps mbelt windbelt tshirt88",
      note: "Maces cost no speed. Shield X is the only faster off hand.",
    },
  }; }
  const SPEED_TIER_GUIDE = speedTierGuide();
  const GEAR_TIER_SCORES = ["Single target", "AOE damage", "Healing one", "Healing all", "Survival", "Mobility", "Utility", "Range", "Gear dependency", "Cost to be decent"];

  /** Turns "coat+9" into { name, level }; an item without a level has none. */
  function gearTierItem(text) {
    if (text === "-") return null;
    const [name, level] = text.split("+");
    return level === undefined ? { name } : { name, level: Number(level) };
  }
  const GEAR_TIER_CLASSES = ["mage", "paladin", "priest", "ranger", "rogue", "warrior", "merchant"];
  const GEAR_TIER_CLASS_LABELS = { mage: "Mage", paladin: "Paladin", priest: "Priest", ranger: "Ranger", rogue: "Rogue", warrior: "Warrior", merchant: "Merchant" };
  const GEAR_TIER_CLASS_COLORS = { mage: "#BFA7FF", paladin: "#FFD36A", priest: "var(--gx-lime)", ranger: "#76E6A3", rogue: "#FF91C8", warrior: "#FF9B73", merchant: "#7FD1FF" };
  const GEAR_TIER_SLOT_NAMES = ["Earring I", "Helmet", "Earring II", "Amulet", "Main Hand", "Chest", "Off Hand", "Cape", "Ring I", "Pants", "Ring II", "Orb", "Belt", "Shoes", "Gloves", "Elixir"];
  let gearTiersSelectedClass = "warrior";
  let gearTiersSelectedTier = 1;
  let gearTiersRole = "single";
  let gearTiersSlotFilter = "all";
  let gearTiersMissingOnly = false;
  let bestiarySelectedId = "";
  let bestiaryFilter = "all";
  let bestiarySort = "name";
  let bestiarySearch = "";
  const TRIO_LOG_CATEGORIES = [
    { key: "all", label: "All activity", color: "var(--gx-text)" },
    { key: "targeting", label: "Targeting", color: "var(--gx-lime)" },
    { key: "combat", label: "Combat", color: "#62d985" },
    { key: "movement", label: "Movement", color: "#67a7ff" },
    { key: "safety", label: "Safety", color: "#ef6868" },
    { key: "formation", label: "Formation", color: "#f0c766" },
    { key: "supplies", label: "Supplies", color: "#ff9e64" },
    { key: "system", label: "System", color: "var(--gx-dim)" },
  ];
  let trioLogFilter = "all";
  let trioLogSearch = "";
  let merchantPontyLogFilter = "all";
  let merchantPontyLogClearArmedAt = 0;
  let merchantUpgradeDraft = null;
  let selectedSkillId = null;

  const parseJson = (raw) => { if (typeof raw !== "string") return raw; try { return JSON.parse(raw); } catch (_) { return raw; } };
  const clone = (value) => { if (value === undefined) return undefined; try { return JSON.parse(JSON.stringify(value)); } catch (_) { return value; } };
  const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
  const getPath = (value, path) => path.split(".").reduce((current, part) => current == null ? undefined : current[part], value);
  function setPath(value, path, nextValue) { const parts = path.split("."); let cursor = value; parts.slice(0, -1).forEach((part) => { if (!isObject(cursor[part])) cursor[part] = {}; cursor = cursor[part]; }); cursor[parts[parts.length - 1]] = nextValue; }
  const safeText = (value) => String(value ?? "");
  const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  const formatNumber = (value) => Number.isFinite(Number(value)) ? Number(value).toLocaleString() : "—";
  const timestamp = (value) => { if (typeof value === "number" && Number.isFinite(value)) return value; if (typeof value === "string") { const numeric = Number(value); if (Number.isFinite(numeric)) return numeric; const parsed = Date.parse(value); if (Number.isFinite(parsed)) return parsed; } return Number.NaN; };
  const formatTime = (value) => Number.isFinite(timestamp(value)) ? new Date(timestamp(value)).toLocaleTimeString() : "—";
  const fresh = (state, age = MAX_STATE_AGE) => !!(state && timestamp(state.updatedAt) && Date.now() - timestamp(state.updatedAt) <= age);
  const first = (...values) => values.find((value) => value !== undefined && value !== null && value !== "");

  function visibleEntries(snapshot) { return Object.entries((snapshot && snapshot.entries) || {}).filter(([key]) => SAFE_KEY_PATTERN.test(key) && !HIDDEN_KEY_PATTERN.test(key)).map(([key, raw]) => ({ key, raw, value: parseJson(raw) })).sort((a, b) => a.key.localeCompare(b.key)); }
  function merchantStorageEntries(primary, suffix, legacyMatcher) {
    const result = [];
    const seen = new Set();
    const add = (item) => { if (item && !seen.has(item.key)) { seen.add(item.key); result.push(item); } };
    add(entry(primary));
    visibleEntries(activeSnapshot).filter((item) => item.key.endsWith(suffix)).forEach(add);
    if (legacyMatcher) {
      Object.entries((activeSnapshot && activeSnapshot.entries) || {})
        .filter(([key]) => !HIDDEN_KEY_PATTERN.test(key) && legacyMatcher(key))
        .map(([key, raw]) => ({ key, raw, value: parseJson(raw) }))
        .sort((a, b) => a.key.localeCompare(b.key))
        .forEach(add);
    }
    return result;
  }
  const parsedRecords = new WeakMap();
  const huntRecord = () => (entry(LEADER_NAME + ".Trio.monsterHuntLog") || entry(LEADER_NAME + ".Trio.monsterHunt"))?.value;
  function entry(key) {
    const entries = activeSnapshot?.entries;
    if (!entries || !Object.hasOwn(entries, key) || !SAFE_KEY_PATTERN.test(key) || HIDDEN_KEY_PATTERN.test(key)) return null;
    let cache = parsedRecords.get(entries);
    if (!cache) parsedRecords.set(entries, cache = new Map());
    const raw = entries[key];
    if (!cache.has(key) || cache.get(key).raw !== raw) cache.set(key, { key, raw, value: parseJson(raw) });
    return cache.get(key);
  }
  function entrySuffix(suffix) {
    const keys = Object.keys(activeSnapshot?.entries || {}).filter(key => key.endsWith(suffix)).sort((a,b) => a.localeCompare(b));
    return keys.filter(key => key.startsWith(MERCHANT_NAME)).map(entry).find(Boolean) || keys.map(entry).find(Boolean) || null;
  }
  function publisherEntry(name, record, fallback = []) { return entry(name + ".CaracAL." + record) || fallback.map((key) => entry(key)).find(Boolean) || null; }
  function stateFor(name) { const item = entry(name === MERCHANT_NAME ? MERCHANT_STATE_KEY : name + ".Trio.state"); return isObject(item?.value) ? item.value : {}; }
  function trioRosterStatus() {
    const value = entry(TRIO_RUNTIME_STATUS_KEY)?.value;
    return isObject(value) && Date.now() - timestamp(value.updatedAt) <= 15000 ? value : null;
  }
  function trioMemberDefinition(name) {
    const configured = TEAM.find((member) => member.name === name);
    if (configured) return configured;
    const state = stateFor(name);
    return { name, role: String(state.ctype || "rogue").toUpperCase().slice(0, 3), color: "#c58cff" };
  }
  function activeTrioTeam() {
    if (window.CARACAL_TEAM?.loneWolf) return TRIO.slice();
    const published = trioRosterStatus();
    let names = Array.isArray(published?.activeTeam) && published.activeTeam.includes(LEADER_NAME) && published.activeTeam.length >= TRIO.length ? published.activeTeam : null;
    if (!names) {
      names = TRIO.map((member) => member.name);
      const presence = entry(MERCHANT_NAME + ".CrabFarm.presence")?.value;
      const presenceAt = timestamp(presence?.updatedAt);
      if (isObject(presence) && presence.mode === "trio" && presence.ctype === "rogue" &&
          typeof presence.name === "string" && /^[A-Za-z0-9]{1,32}$/.test(presence.name) &&
          Number.isFinite(presenceAt) && Date.now() - presenceAt <= 90000 &&
          presence.name !== MERCHANT_NAME && !TEAM.some((member) => member.name === presence.name)) {
        const ranger = stateFor(TRIO.find((member) => member.ctype === "ranger")?.name);
        const rangerAt = timestamp(ranger.updatedAt);
        const rangerFresh = Number.isFinite(rangerAt) && Date.now() - rangerAt <= 90000 && ranger.runtimeActive !== false;
        if (rangerFresh) names.push(presence.name);
        else names[Math.min(2, names.length)] = presence.name;
      }
    }
    const safeNames = names.filter((name, index) => typeof name === "string" && /^[A-Za-z0-9]{1,32}$/.test(name) &&
      name !== MERCHANT_NAME && names.indexOf(name) === index).slice(0, 4);
    return safeNames.map(trioMemberDefinition);
  }
  function characterStateFor(name) {
    const record = publisherEntry(name, "Dashboard.v2");
    const dashboard = isObject(record?.value) ? record.value : null;
    if (!dashboard) return stateFor(name);
    const identity = dashboard.identity || {};
    const location = dashboard.location || {};
    const vitals = dashboard.vitals || {};
    const status = dashboard.status || {};
    const target = dashboard.target || {};
    return {
      ...dashboard,
      name: identity.name || dashboard.characterName || name,
      role: identity.class || identity.ctype,
      ctype: identity.ctype || identity.class,
      skin: identity.skin || dashboard.skin || dashboard.appearance?.skin,
      cx: Array.isArray(identity.cx) ? identity.cx : (Array.isArray(dashboard.cx) ? dashboard.cx : (Array.isArray(dashboard.appearance?.cx) ? dashboard.appearance.cx : [])),
      level: identity.level,
      hp: vitals.hp,
      max_hp: vitals.maxHp,
      mp: vitals.mp,
      max_mp: vitals.maxMp,
      partyShare: dashboard.partyShare ?? vitals.partyShare ?? stateFor(name).partyShare,
      xp: vitals.xp,
      max_xp: vitals.maxXp,
      map: location.map,
      x: location.x,
      y: location.y,
      rip: dashboard.rip,
      scriptPaused: status.paused,
      phase: status.phase,
      currentAction: status.currentAction,
      targetName: target.name,
      targetType: target.type,
    };
  }
  const METRICS_DASHBOARDS = new Set(["trio-combat", "trio-stats", "trio-graphs", "trio-timeline"]);
  let snapshotSeen = null;
  let snapshotSequence = 0, onStorageSnapshot, acceptedSequence = 0;
  async function readSnapshot() {
    const sequence = ++snapshotSequence, had = snapshotSeen, open = Array.from(document.querySelectorAll("." + WINDOW_CLASS)).filter(panel => !panel.matches?.(".pi-rolled, .caracal-minimized")).map(panel => panel.dataset.piDashboardId), query = new URLSearchParams();
    if (!open.includes("script-storage")) query.set("metrics", open.some((id) => METRICS_DASHBOARDS.has(id)) ? "1" : "0");
    if (query.has("metrics")) query.set("logs", String((open.some(id => ["merchant-log", "logs"].includes(id)) ? 1 : 0) |
      (open.includes("merchant-ponty") ? 2 : 0) | (open.includes("trio-log") ? 4 : 0)));
    if (had) query.set("since", had.revision);
    const response = await fetch(STORAGE_ENDPOINT + "?" + query, { cache: "no-store", signal: globalThis.AbortSignal?.timeout?.(12000) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared script storage is unavailable");
    if (sequence < acceptedSequence) return { ...snapshotSeen, entries: { ...snapshotSeen.entries } };
    if (payload.base) {
      if (payload.base !== had?.revision) throw new Error("Storage revision changed");
      for (const [key, patch] of Object.entries(payload.patches || {})) {
        const value = { ...JSON.parse(had.entries[key]), ...patch.fields };
        for (const field of patch.remove) delete value[field];
        if (patch.rows) {
          const [offset, count, add] = patch.rows;
          value.entries = value.entries.slice(offset, offset + count).concat(add);
        }
        payload.entries[key] = JSON.stringify(value);
      }
      payload.entries = { ...had.entries, ...payload.entries };
      (payload.removed || []).forEach((key) => { delete payload.entries[key]; });
    }
    acceptedSequence = sequence;
    snapshotSeen = { revision: payload.revision, entries: { ...payload.entries } };
    onStorageSnapshot?.(payload, sequence);
    return payload;
  }
  onStorageSnapshot = (snapshot, sequence) => {
    if (!marketCheckoutBusy && sequence > marketCartApplied) marketCartApply(snapshot, sequence);
  };
  async function readMerchantLiveState() {
    const response = await fetch(MERCHANT_LIVE_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The live merchant runtime is unavailable");
    merchantLiveState = payload.state || payload;
    return merchantLiveState;
  }
  async function readMerchantStandState(force = false) {
    const stored = entry("CaracAL.Stand.v1") || entry(MERCHANT_NAME + ".CaracAL.Stand.v1");
    const cached = isObject(stored?.value) ? stored.value : null;
    const cachedItems = (Array.isArray(cached?.listings) ? cached.listings : []).map((listing) => ({
      ...(isObject(listing?.item) ? listing.item : {}),
      slot: listing?.slot,
      price: listing?.price ?? listing?.item?.price,
      p: listing?.property || "",
      side: listing?.buyerOnly ? "BUY" : (listing?.item?.side || "SELL"),
      want: listing?.want || null, giveaway: listing?.giveaway || null, joined: listing?.joined || 0,
    })).filter((item) => item.name);
    if (!force && cached) {
      merchantStandState = {
        ...cached,
        character: cached.owner || MERCHANT_NAME,
        stand: cached.open ? "Open" : "Closed",
        ownItems: cachedItems,
        listingSource: "saved",
        listingUpdatedAt: cached.updatedAt,
      };
      return merchantStandState;
    }
    const response = await fetch(MERCHANT_STAND_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The live merchant stand is unavailable");
    const liveItems = Array.isArray(payload.ownItems) ? payload.ownItems : [];
    const useCachedListings = !liveItems.length && cachedItems.length > 0;
    merchantStandState = {
      ...(cached || {}),
      ...payload,
      character: payload.character || cached?.owner || MERCHANT_NAME,
      stand: typeof payload.stand === "boolean" ? (payload.stand ? "Open" : "Closed") : (payload.stand || (cached?.open ? "Open" : "Closed")),
      ownItems: useCachedListings ? cachedItems : liveItems,
      listingSource: useCachedListings ? "saved" : "live",
      listingUpdatedAt: useCachedListings ? cached?.updatedAt : payload.updatedAt,
    };
    return merchantStandState;
  }
  let merchantMarketFilter = { query: "", server: "", side: "SELL" };
  let merchantMarketLimit = 60;
  let merchantMarketStandsAt = 0;
  let merchantMarketTrendsAt = 0;
  /** The server's account-wide feed covers every realm. Keeps live stands and trend history updated independently so neither view wipes the other. */
  async function readRealmMarket(force = false, forDashboard = activeDashboard) {
    const needTrends = forDashboard === "merchant-market-trends" || !merchantMarketTrends?.listings;
    const needStands = forDashboard === "merchant-market" || !Array.isArray(merchantMarketState?.playerStands) || !merchantMarketState.playerStands.length;
    const fetchOne = async (wantTrends) => {
      const known = force ? 0 : (wantTrends ? merchantMarketTrendsAt : merchantMarketStandsAt);
      const response = await fetch(MERCHANT_MARKET_ENDPOINT + "?since=" + known + (wantTrends ? "&trends=1" : ""), { cache: "no-store" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || payload.source !== "realm") return false;
      const stamp = Number(payload.updatedAt) || 0;
      if (wantTrends) {
        if (!payload.unchanged) {
          if (payload.trends) merchantMarketTrends = payload.trends;
          merchantMarketTrendsAt = stamp;
        }
        const prevStands = Array.isArray(merchantMarketState?.playerStands) ? merchantMarketState.playerStands : [];
        merchantMarketState = {
          ...(isObject(merchantMarketState) ? merchantMarketState : {}),
          live: payload.live ?? merchantMarketState?.live ?? true,
          source: "realm",
          updatedAt: merchantMarketStandsAt || stamp || merchantMarketState?.updatedAt || 0,
          playerStands: prevStands,
          visibleStandCount: prevStands.length,
        };
      } else {
        if (!payload.unchanged) {
          const stands = Array.isArray(payload.playerStands) ? payload.playerStands : [];
          merchantMarketStandsAt = stamp;
          merchantMarketState = {
            ...(isObject(merchantMarketState) ? merchantMarketState : {}),
            ...payload,
            source: "realm",
            updatedAt: stamp,
            playerStands: stands,
            visibleStandCount: Number(payload.visibleStandCount ?? stands.length),
          };
        }
      }
      return true;
    };
    let ok = false;
    if (needStands) ok = await fetchOne(false) || ok;
    if (needTrends) ok = await fetchOne(true) || ok;
    if (!ok) return false;
    const seen = entry("CaracAL.Market.v1") || entry(MERCHANT_NAME + ".CaracAL.Market.v1");
    const near = Date.now() - (marketTrendTimestamp(seen?.value?.updatedAt) || 0) < 30000 && Array.isArray(seen.value.listings) ? seen.value.listings : [];
    merchantMarketState.nearby = new Map(near.map((listing) => [listing.seller, listing.ownerId || listing.seller]));
    merchantMarketState.server = isObject(seen?.value?.server) ? seen.value.server : null;
    return true;
  }
  async function readMerchantMarketState(force = false, forDashboard = activeDashboard) {
    if (await readRealmMarket(force, forDashboard).catch(() => false)) return merchantMarketState;
    const stored = entry("CaracAL.Market.v1") || entry(MERCHANT_NAME + ".CaracAL.Market.v1");
    if (!force && isObject(stored?.value)) {
      const value = stored.value;
      const groups = new Map();
      (Array.isArray(value.listings) ? value.listings : []).forEach((listing) => {
        const key = [listing.seller, listing.map, listing.x, listing.y].join("\u0000");
        const group = groups.get(key) || { name: listing.seller || "Player stand", map: listing.map, x: listing.x, y: listing.y, listings: [] };
         group.id = listing.ownerId || group.id || null;
         group.listings.push({ ...(listing.item || {}), slot: listing.slot, rid: listing.rid || null, ownerId: listing.ownerId || group.id || null, price: listing.price, pricePerItem: listing.pricePerItem, side: listing.side, seller: listing.seller });
        groups.set(key, group);
      });
      merchantMarketState = { ...value, playerStands: Array.from(groups.values()), visibleStandCount: groups.size, live: true };
      await observeMerchantMarketTrends(merchantMarketState);
      return merchantMarketState;
    }
    const response = await fetch(MERCHANT_MARKET_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The live player market is unavailable");
    merchantMarketState = payload;
    await observeMerchantMarketTrends(merchantMarketState);
    return merchantMarketState;
  }
  function marketTrendTimestamp(value) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric < 1e12 ? numeric * 1000 : numeric;
    const parsed = Date.parse(String(value || ""));
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  function emptyMerchantMarketTrends() {
    return { schema: "CaracAL.MarketTrends.v1", version: 2, updatedAt: 0, items: {}, listings: {} };
  }
  function marketTrendHistory(item) {
    if (!isObject(item)) return [];
    const unique = new Map();
    const points = Array.isArray(item.history) ? item.history : [];
    points.forEach((point) => {
      if (!isObject(point) || point.price === null || point.price === undefined || point.price === "") return;
      const at = marketTrendTimestamp(point.at);
      const price = Number(point.price);
      if (!at || !Number.isFinite(price) || price < 0) return;
      unique.set(at + ":" + price, { at, price });
    });
    const legacyAt = marketTrendTimestamp(item.lastSampleAt);
    const legacyPrice = item.lastPrice === null || item.lastPrice === undefined || item.lastPrice === "" ? Number.NaN : Number(item.lastPrice);
    if (legacyAt && Number.isFinite(legacyPrice) && legacyPrice >= 0) unique.set(legacyAt + ":" + legacyPrice, { at: legacyAt, price: legacyPrice });
    return Array.from(unique.values())
      .sort((left, right) => left.at - right.at || left.price - right.price);
  }
  function compactMerchantMarketTrendItems(sourceItems) {
    return Object.fromEntries(Object.entries(sourceItems || {}).filter(([, item]) => isObject(item)).map(([key, item]) => {
      const history = marketTrendHistory(item);
      return [key, { ...item, history }];
    }));
  }
  function parseMerchantMarketTrends(value) {
    let parsed = value;
    if (typeof parsed === "string") {
      try { parsed = JSON.parse(parsed); } catch (_) { parsed = null; }
    }
    if (!isObject(parsed) || !isObject(parsed.items)) return emptyMerchantMarketTrends();
    return {
      schema: "CaracAL.MarketTrends.v1",
      version: 2,
      updatedAt: marketTrendTimestamp(parsed.updatedAt) || 0,
      items: parsed.items,
      listings: isObject(parsed.listings) ? parsed.listings : {},
    };
  }
  function mergeMerchantMarketTrends(leftValue, rightValue) {
    const left = parseMerchantMarketTrends(leftValue);
    const right = parseMerchantMarketTrends(rightValue);
    const items = { ...left.items };
    Object.entries(right.items).forEach(([key, incoming]) => {
      if (!isObject(incoming)) return;
      const previous = items[key];
      if (!isObject(previous)) { items[key] = incoming; return; }
      const previousLastSeen = marketTrendTimestamp(previous.lastSeenAt) || 0;
      const incomingLastSeen = marketTrendTimestamp(incoming.lastSeenAt) || 0;
      const latest = incomingLastSeen >= previousLastSeen ? incoming : previous;
      const lowValues = [Number(previous.lowestPrice), Number(incoming.lowestPrice)].filter((value) => Number.isFinite(value) && value >= 0);
      const highValues = [Number(previous.highestPrice), Number(incoming.highestPrice)].filter((value) => Number.isFinite(value) && value >= 0);
      const firstSeenValues = [marketTrendTimestamp(previous.firstSeenAt), marketTrendTimestamp(incoming.firstSeenAt)].filter((value) => Number.isFinite(value) && value > 0);
      const history = marketTrendHistory({ history: [...marketTrendHistory(previous), ...marketTrendHistory(incoming)] });
      items[key] = {
        ...previous,
        ...latest,
        lowestPrice: lowValues.length ? Math.min(...lowValues) : null,
        highestPrice: highValues.length ? Math.max(...highValues) : null,
        firstSeenAt: firstSeenValues.length ? Math.min(...firstSeenValues) : null,
        lastSeenAt: Math.max(previousLastSeen, incomingLastSeen),
        lastSampleAt: Math.max(marketTrendTimestamp(previous.lastSampleAt) || 0, marketTrendTimestamp(incoming.lastSampleAt) || 0, history[history.length - 1]?.at || 0),
        samples: Math.max(Number(previous.samples) || 0, Number(incoming.samples) || 0, history.length),
        history,
      };
    });
    const listings = { ...left.listings };
    Object.entries(right.listings).forEach(([key, incoming]) => {
      if (!isObject(incoming)) return;
      const previous = listings[key];
      if (!isObject(previous)) { listings[key] = incoming; return; }
      const history = marketTrendHistory({ history: [...(previous.priceHistory || []), ...(incoming.priceHistory || [])] });
      const previousLastSeen = marketTrendTimestamp(previous.lastSeenAt) || 0;
      const incomingLastSeen = marketTrendTimestamp(incoming.lastSeenAt) || 0;
      const latest = incomingLastSeen >= previousLastSeen ? incoming : previous;
      const firstSeenValues = [marketTrendTimestamp(previous.firstSeenAt), marketTrendTimestamp(incoming.firstSeenAt)].filter((value) => Number.isFinite(value) && value > 0);
      listings[key] = {
        ...previous,
        ...latest,
        firstSeenAt: firstSeenValues.length ? Math.min(...firstSeenValues) : 0,
        lastSeenAt: Math.max(previousLastSeen, incomingLastSeen),
        seenCount: Math.max(Number(previous.seenCount) || 0, Number(incoming.seenCount) || 0),
        priceHistory: history,
      };
    });
    return {
      schema: "CaracAL.MarketTrends.v1",
      version: 2,
      updatedAt: Math.max(left.updatedAt, right.updatedAt),
      items: compactMerchantMarketTrendItems(items),
      listings,
    };
  }
  async function persistMerchantMarketTrends() {
    if (typeof window.PiOperationsViewOnly === "function" && window.PiOperationsViewOnly()) { merchantMarketTrendsSaveError = ""; return null; }
    if (!merchantMarketTrends || merchantMarketTrendsSavePromise) return merchantMarketTrendsSavePromise;
    const saveAt = Date.now();
    const revision = merchantMarketTrendsRevision;
    const store = { ...merchantMarketTrends, updatedAt: saveAt };
    const body = JSON.stringify({ set: { [MERCHANT_MARKET_TRENDS_KEY]: JSON.stringify(store) } });
    merchantMarketTrendsLastAttemptAt = saveAt;
    const write = (async () => {
      try {
        const response = await fetch(SYNC_ENDPOINT, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body,
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared market trend storage is unavailable");
        activeSnapshot = payload;
        const stored = entry(MERCHANT_MARKET_TRENDS_KEY);
        merchantMarketTrends = mergeMerchantMarketTrends(store, stored?.value);
        if (merchantMarketTrendsRevision === revision) merchantMarketTrendsDirty = false;
        merchantMarketTrendsSaveError = "";
        return true;
      } catch (error) {
        merchantMarketTrendsSaveError = error?.message || "Market trend history could not be saved";
        return false;
      }
    })();
    merchantMarketTrendsSavePromise = write;
    const saved = await write;
    if (merchantMarketTrendsSavePromise === write) merchantMarketTrendsSavePromise = null;
    return saved;
  }
  async function observeMerchantMarketTrends(state) {
    if (!isObject(state)) return;
    const stored = entry(MERCHANT_MARKET_TRENDS_KEY);
    merchantMarketTrends = mergeMerchantMarketTrends(merchantMarketTrends, stored?.value);
    const updatedAt = marketTrendTimestamp(state.updatedAt) || Date.now();
    const serverRegion = String(state.server?.region || state.serverRegion || "");
    const serverId = String(state.server?.id || state.serverId || "");
    const observations = new Map();
    const listingObservations = new Map();
    (Array.isArray(state.playerStands) ? state.playerStands : []).forEach((stand) => {
      (Array.isArray(stand?.listings) ? stand.listings : []).forEach((listing) => {
        const name = String(listing?.name || "").trim();
        if (!name || listing.giveaway) return;
        const level = Math.max(0, Number(listing.level) || 0);
        const side = String(listing.side || (listing.buyerOnly || listing.b ? "BUY" : "SELL")).toUpperCase();
        const currency = String(listing.currency || "gold");
        const sourcePrice = listing.price === null || listing.price === undefined ? Number.NaN : Number(listing.price);
        const explicitPrice = listing.pricePerItem === null || listing.pricePerItem === undefined ? Number.NaN : Number(listing.pricePerItem);
        const listedPrice = Number.isFinite(explicitPrice) && explicitPrice >= 0
          ? explicitPrice
          : Number.isFinite(sourcePrice) && sourcePrice >= 0
            ? sourcePrice
            : Number.NaN;
        if (!Number.isFinite(listedPrice)) return;
        const seller = String(listing.seller || stand.name || "Unknown seller");
        const ownerId = String(listing.ownerId || stand.id || "");
        const map = String(stand.map || listing.map || state.map || "");
        const slot = listing.slot === undefined || listing.slot === null ? "" : String(listing.slot);
        const rid = String(listing.rid || "");
        const listingKey = JSON.stringify([serverRegion, serverId, ownerId || seller, rid, slot, name, level, side, currency]);
        listingObservations.set(listingKey, {
          name, level, side, currency, seller, ownerId, map, slot, rid,
          price: listedPrice,
        });
        const key = JSON.stringify([serverRegion, serverId, name, level, side, currency]);
        const row = observations.get(key) || {
          name, level, side, currency, serverRegion, serverId,
          lowestPrice: listedPrice,
          highestPrice: listedPrice,
          bestPrice: listedPrice,
          map,
        };
        row.lowestPrice = Math.min(row.lowestPrice, listedPrice);
        row.highestPrice = Math.max(row.highestPrice, listedPrice);
        if ((side === "BUY" && listedPrice > row.bestPrice) || (side !== "BUY" && listedPrice < row.bestPrice)) row.bestPrice = listedPrice;
        observations.set(key, row);
      });
    });
    let changed = false;
    let importantChange = false;
    const observedAt = Date.now();
    observations.forEach((observation, key) => {
      const previous = merchantMarketTrends.items[key];
      const oldLastSeen = marketTrendTimestamp(previous?.lastSeenAt) || 0;
      const oldLow = Number(previous?.lowestPrice);
      const oldHigh = Number(previous?.highestPrice);
      const oldLastPrice = Number(previous?.lastPrice);
      const previousHistory = marketTrendHistory(previous);
      const previousSampleAt = previousHistory[previousHistory.length - 1]?.at || marketTrendTimestamp(previous?.lastSampleAt) || 0;
      const lowestPrice = previous && Number.isFinite(oldLow) ? Math.min(oldLow, observation.lowestPrice) : observation.lowestPrice;
      const highestPrice = previous && Number.isFinite(oldHigh) ? Math.max(oldHigh, observation.highestPrice) : observation.highestPrice;
      const newObservation = !previous || updatedAt > oldLastSeen;
      const priceChanged = !previous || !Number.isFinite(oldLastPrice) || observation.bestPrice !== oldLastPrice;
      const sampleDue = !previousHistory.length || observedAt - previousSampleAt >= MERCHANT_MARKET_TREND_SAMPLE_INTERVAL;
      const addSample = priceChanged || sampleDue;
      const history = addSample ? [...previousHistory, { at: observedAt, price: observation.bestPrice }] : previousHistory;
      const lastSeenAt = Math.max(oldLastSeen, updatedAt, addSample ? observedAt : 0);
      const latestPrice = updatedAt >= oldLastSeen || priceChanged ? observation.bestPrice : oldLastPrice;
      const record = {
        name: observation.name,
        level: observation.level,
        side: observation.side,
        currency: observation.currency,
        serverRegion: observation.serverRegion,
        serverId: observation.serverId,
        map: updatedAt >= oldLastSeen ? observation.map : previous?.map || "",
        lastPrice: Number.isFinite(latestPrice) ? latestPrice : observation.bestPrice,
        lowestPrice,
        highestPrice,
        firstSeenAt: Math.min(marketTrendTimestamp(previous?.firstSeenAt) || updatedAt, updatedAt),
        lastSeenAt,
        lastSampleAt: addSample ? observedAt : previousSampleAt || updatedAt,
        samples: (Number(previous?.samples) || 0) + (newObservation ? 1 : 0),
        history,
      };
      if (!previous || newObservation || addSample || lowestPrice !== oldLow || highestPrice !== oldHigh || record.lastPrice !== oldLastPrice) changed = true;
      if (!previous || lowestPrice !== oldLow || highestPrice !== oldHigh) importantChange = true;
      merchantMarketTrends.items[key] = record;
    });
    listingObservations.forEach((observation, key) => {
      const previous = merchantMarketTrends.listings[key];
      const oldPrice = Number(previous?.lastPrice);
      const priceChanged = !previous || !Number.isFinite(oldPrice) || observation.price !== oldPrice;
      const history = marketTrendHistory({ history: [...(Array.isArray(previous?.priceHistory) ? previous.priceHistory : []), ...(priceChanged ? [{ at: observedAt, price: observation.price }] : [])] });
      const record = {
        name: observation.name,
        level: observation.level,
        side: observation.side,
        currency: observation.currency,
        serverRegion,
        serverId,
        seller: observation.seller,
        ownerId: observation.ownerId,
        map: observation.map,
        slot: observation.slot,
        rid: observation.rid,
        firstSeenAt: marketTrendTimestamp(previous?.firstSeenAt) || observedAt,
        lastSeenAt: observedAt,
        lastPrice: observation.price,
        seenCount: (Number(previous?.seenCount) || 0) + 1,
        priceHistory: history,
      };
      if (!previous || priceChanged || record.lastSeenAt !== marketTrendTimestamp(previous.lastSeenAt)) changed = true;
      if (!previous || priceChanged) importantChange = true;
      merchantMarketTrends.listings[key] = record;
    });
    if (changed) {
      merchantMarketTrendsDirty = true;
      merchantMarketTrendsRevision += 1;
    }
    const now = Date.now();
    const lastSavedAt = marketTrendTimestamp(merchantMarketTrends.updatedAt) || 0;
    const retryAfterFailure = !!merchantMarketTrendsSaveError && now - merchantMarketTrendsLastAttemptAt >= 30000;
    if (merchantMarketTrendsDirty && (importantChange || now - lastSavedAt >= 60000 || retryAfterFailure)) {
      await persistMerchantMarketTrends();
    }
  }
  async function readMerchantSkillsState() {
    const response = await fetch(MERCHANT_SKILLS_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The live merchant skills catalog is unavailable");
    merchantSkillsState = payload;
    return merchantSkillsState;
  }
  async function sendMerchantAction(panel, action, payload = {}) {
    try {
      statusNode(panel, "Sending " + action.toUpperCase() + " to the active merchant...");
      const response = await fetch(MERCHANT_ACTION_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload }),
        cache: "no-store",
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || "The merchant action was rejected");
       statusNode(panel, action.toUpperCase() + " was accepted by CaracAL.");
       if (action === "mail") await readMail(true).catch(() => {});
       if (action === "stand") await readMerchantStandState(true).catch(() => {});
       if (action === "market") await readMerchantMarketState(true).catch(() => {});
       merchantLiveState = await readMerchantLiveState().catch(() => merchantLiveState);
       renderActive(panel);
    } catch (error) {
      statusNode(panel, error.message || "The merchant action failed.", true);
    }
  }
  async function writeEntries(set, expected) {
    const serialized = {};
    Object.entries(set || {}).forEach(([key, value]) => { if (SAFE_KEY_PATTERN.test(key) && !HIDDEN_KEY_PATTERN.test(key)) serialized[key] = JSON.stringify(value); });
    const response = await fetch(SYNC_ENDPOINT, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ set: serialized, expected }), cache: "no-store" });
    const payload = await response.json().catch(() => ({})); if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared script storage rejected the update"); activeSnapshot = payload; return payload;
  }
  async function clearAllStorage(panel, button) {
    if (!window.confirm("Stop every CaracAL+ client and permanently clear all shared localStorage records?")) return;
    button.disabled = true;
    try {
      statusNode(panel, "Stopping all CaracAL+ clients and clearing shared localStorage...", false, false);
      const response = await fetch(CLEAR_STORAGE_ENDPOINT, {
        method: "POST",
        headers: { accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
      });
      const responseText = await response.text();
      let payload = {};
      try { payload = responseText ? JSON.parse(responseText) : {}; } catch (_) {}
      if (response.status === 401 || response.status === 403) throw new Error("Your CaracAL session has expired. Sign in again to clear storage.");
      if (!response.ok || !payload.ok) throw new Error(payload.error || `The Pi returned HTTP ${response.status} while clearing storage`);
      activeSnapshot = payload;
      storageEditorKey = "";
      settingsDirty = false;
      renderActive(panel);
      statusNode(panel, `Completed: stopped ${Number(payload.stoppedCount) || 0} CaracAL+ client(s) and cleared ${Number(payload.clearedCount) || 0} localStorage record(s).`);
    } catch (error) {
      statusNode(panel, error.message || "Unable to stop clients and clear shared localStorage.", true);
    } finally {
      button.disabled = false;
    }
  }
  async function readTrioGameData() {
    if (trioGameDataPromise) return trioGameDataPromise;
    trioGameDataPromise = fetch(GAME_DATA_ENDPOINT, { cache: "no-store" }).then(async (response) => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error(payload.error || "Cached game data is unavailable");
      trioGameData = payload;
      return payload;
    }).finally(() => { trioGameDataPromise = null; });
    return trioGameDataPromise;
  }
  async function readMail(force = false) {
    if (signedOut()) return (mailState = { count: 0, messages: [], error: null });
    const stored = entry("CaracAL.Mail.v1") || entry(MERCHANT_NAME + ".CaracAL.Mail.v1");
    if (!force && isObject(stored?.value)) {
      const value = stored.value;
      mailState = { ...value, count: Number(value.unreadCount) || 0, messages: Array.isArray(value.messages) ? value.messages : [], error: value.unavailableReason || null };
      return mailState;
    }
    const response = await fetch(MAIL_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The server-side mail inbox is unavailable");
    mailState = payload;
    return mailState;
  }
  async function readActivity() {
    const response = await fetch(ACTIVITY_ENDPOINT, { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The server-side activity log is unavailable");
    activityState = payload;
    return activityState;
  }
  function make(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => { if (key === "class") node.className = value; else if (key === "text") node.textContent = value; else if (key === "style") Object.assign(node.style, value); else if (key.startsWith("data-")) node.setAttribute(key, value); else if (key in node) node[key] = value; else node.setAttribute(key, value); });
    children.flat().forEach((child) => { if (child !== undefined && child !== null) node.append(child.nodeType ? child : document.createTextNode(String(child))); }); return node;
  }
  let gameCatalogIndex = { items: null, byKey: new Map() };
  const ITEM_TITLES = { shiny: ["Shiny"], lucky: ["Lucky"], glitched: ["Glitched"], legacy: ["Legacy"], superfast: ["Super Fast", "weapon"], fast: ["Fast", "weapon"], sniper: ["Sniper's", "weapon"], firehazard: ["Hazardous", "weapon"], critmonger: ["Monger's", "weapon"],
    festive: ["Festive", "cape"], stomped: ["Stomped", "helmet"], gooped: ["Gooped", "pants"], abtesting: ["Tester's", "orb"] };
  /** Settings name of an item. One with a bonus title is an item of its own: "coat@shiny". */
  function itemKey(item) {
    const title = [item?.property, item?.p, ...(item?.ps || item?.metadata?.ps || [])].find((id) => typeof id === "string" && id && id !== "cavefound");
    return item?.name ? item.name + (title ? "@" + title : "") : "";
  }
  /** Titled items that fit a search such as "shiny bow". Only words that start like a title bring them up. */
  function titledItemNames(text) {
    const wanted = String(text).trim().toLowerCase(), items = Array.isArray(trioGameData.items) ? trioGameData.items : [];
    return Object.entries(ITEM_TITLES).flatMap(([title, [label, kind]]) => {
      const name = label.toLowerCase(), word = wanted.split(/\s+/).find((part) => part.length > 2 && name.startsWith(part));
      if (!wanted.includes(name) && !word) return [];
      const rest = wanted.replace(wanted.includes(name) ? name : word, "").trim();
      return items.filter((item) => {
        const definition = isObject(item?.definition) ? item.definition : item || {};
        return (definition.upgrade || definition.compound) && (!kind || (kind === "weapon" ? definition.wtype : definition.type === kind)) && (merchantLootItemLabel(item.id) + " " + item.id).toLowerCase().includes(rest);
      }).map((item) => item.id + "@" + title);
    });
  }
  function gameCatalogItem(name) {
    const key = String(name || "").split("@")[0];
    if (!key) return null;
    const items = Array.isArray(trioGameData.items) ? trioGameData.items : [];
    if (gameCatalogIndex.items !== items) {
      const byKey = new Map();
      items.forEach((item) => [item?.id, item?.name].forEach((label) => {
        if (label && !byKey.has(String(label))) byKey.set(String(label), item);
      }));
      gameCatalogIndex = { items: Array.isArray(trioGameData.items) ? items : null, byKey };
    }
    return gameCatalogIndex.byKey.get(key) || null;
  }
  function resolveGameSkin(skin, actual = null) {
    const requested = String(skin || "");
    const itemName = String(actual?.name || "");
    if (requested && window.G?.positions?.[requested]) return requested;
    const requestedCatalog = gameCatalogItem(requested);
    const actualCatalog = gameCatalogItem(itemName);
    return String(requestedCatalog?.skin || actualCatalog?.skin || requested || itemName);
  }
  function normalizeGameMarkupImages(root) {
    root.querySelectorAll("img").forEach((image) => {
      const source = image.getAttribute("src") || "";
      if (!source || /^(?:data:|blob:)/i.test(source)) return;
      try {
        const resolved = new URL(source, `${SPRITE_ORIGIN}/`);
        if (/^\/images\//i.test(resolved.pathname)) {
          image.src = `${SPRITE_ORIGIN}${resolved.pathname}${resolved.search}${resolved.hash}`;
        } else if (!/^(?:https?:|\/\/)/i.test(source)) {
          image.src = resolved.href;
        }
      } catch (_) { }
    });
  }

  function normalizeGameItemContainerMarkup(markup, size = 38) {
    const cell = Number(size) || 38;
    return String(markup || "")
      .replace(
        "margin: 2px; border: 2px solid",
        "margin: 0; box-sizing: border-box; border: 2px solid",
      )
      .replace(
        "background: black; position: absolute; bottom: -2px; left: -2px; border: 2px solid",
        `background: black; position: absolute; bottom: 0; left: 0; width: ${cell + 6}px; height: ${cell + 6}px; box-sizing: border-box; border: 2px solid`,
      )
      .replace(/border:\s*2px solid [^;]+;?/g, "border: 0;");
  }

  function gameIcon(skin, className = "pi-catalog-icon", actual = null) {
    const node = make("div", { class: className });
    const visualSkin = resolveGameSkin(skin, actual);
    if (!visualSkin) return node;
    try {
      let markup = "";
      if (actual && typeof window.item_container === "function") {
        const itemOptions = { skin: visualSkin, size: 38, draggable: false };
        const itemActual = actual.isSkill
          ? { name: actual.id || actual.name }
          : { name: actual.name, level: actual.level, q: actual.q ?? actual.quantity };
        if (actual.isSkill) itemOptions.skname = actual.id || actual.name;
        markup = window.item_container(itemOptions, itemActual);
        markup = normalizeGameItemContainerMarkup(markup, 38);
      } else if (typeof window.item_container === "function" && window.G?.positions?.[visualSkin]) {
        markup = window.item_container({ skin: visualSkin, size: 38, draggable: false });
      } else if (typeof window.sprite === "function") {
        markup = window.sprite(visualSkin, { scale: 1.45, width: 38, height: 42, overflow: true });
      }
      node.innerHTML = markup || "";
      normalizeGameMarkupImages(node);
      const image = node.querySelector("img");
      if (image) image.addEventListener("error", () => { node.replaceChildren(); node.textContent = visualSkin.slice(0, 2).toUpperCase(); }, { once: true });
      if (!node.firstElementChild) node.textContent = visualSkin.slice(0, 2).toUpperCase();
    } catch (_) {
      node.textContent = visualSkin.slice(0, 2).toUpperCase();
    }
    return node;
  }
  const signedOut = () => typeof window.PiOperationsViewOnly === "function" && window.PiOperationsViewOnly();
  const CHANGING_CALL = /\b(?:send[A-Z]\w*|\w*[a-z]Send\w*|writeEntries|\w*Persist|lootSave|labSave|labToggle|lootImport|standCancel|storageGo|marketSellTo|fightersControl|merchantDeliverClearSaved|clearAllStorage|requestSubmit|dispatchEvent|choose)\(|\/pi-control\//;
  const CHANGING_TEXT = /^(?:apply|save|import|load$|switch$|hop trio|send$|buy$|sell$|stop|reset v3|upgrade once|find the lucky|put |\u{1F680}|\u{1F528})/iu;
  /** Without a login this control stays visible, but nothing can switch it on. */
  function loginOnly(node) {
    if (!signedOut() || node._loginOnly) return node;
    node._loginOnly = true;
    node.setAttribute("disabled", "");
    Object.defineProperty(node, "disabled", { configurable: true, get: () => true, set() {} });
    node.classList.add("needs-login");
    node.title = "Sign in to change this";
    return node;
  }
  const lockIfChanging = (node, text, handler) => (CHANGING_CALL.test(String(handler)) || CHANGING_TEXT.test(String(text).trim()) ? loginOnly(node) : node);
  /** After drawing: the fields of the forms are for people who are signed in. Says so at the top when something is locked. */
  function lockWindow(content) {
    if (!signedOut()) return;
    content.querySelectorAll("form :is(input:not([type=search]), select, textarea), [data-pi-storage-value]").forEach(loginOnly);
    content.querySelectorAll("form button[type=submit]").forEach(loginOnly);
    content.querySelectorAll("button:not([role=tab])").forEach((button) => { if (CHANGING_TEXT.test(button.textContent.trim())) loginOnly(button); });
    const panel = content.closest("." + WINDOW_CLASS) || content;
    if (!panel.querySelector(".needs-login") || content.querySelector(":scope > .login-hint")) return;
    const hint = make("div", { class: "login-hint" }, make("span", { text: "\u{1F512} You can look at everything here. Sign in to change something." })), button = make("button", { type: "button", text: "Sign in" });
    button.addEventListener("click", () => window.PiOpenLogin?.());
    hint.append(button);
    content.prepend(hint);
  }
  function themedButton(text, handler, kind = "normal") {
    const node = make("button", { type: "button", text }); node.addEventListener("click", handler); lockIfChanging(node, text, handler);
    const danger = kind === "danger";
    Object.assign(node.style, { background: kind === "primary" ? "var(--gx-tint)" : danger ? "#4b1e26" : "var(--gx-card)", color: kind === "primary" ? "var(--gx-lime)" : danger ? "#ff9da5" : "var(--gx-text)", border: "1px solid " + (kind === "primary" ? "var(--gx-lime)" : danger ? "#e36b78" : "var(--gx-edge)"), borderRadius: "4px", padding: "5px 10px", cursor: "pointer", font: "11px var(--gx-font)" }); return node;
  }
  function statusNode(panel, message, error = false, remember = true) {
    if (remember && panel) panel.__piDashboardNotice = message ? { message, error } : null;
    const node = panel.querySelector("[data-pi-dashboard-status]");
    if (node) { node.textContent = message || ""; node.style.color = error ? "#ff7777" : "var(--gx-lime)"; node.style.display = message ? "block" : "none"; }
    const inline = panel.querySelector("[data-pi-dashboard-inline-status]");
    if (inline) { inline.textContent = remember ? (message || "") : ""; inline.style.color = error ? "#ff7777" : "#66dd66"; }
  }
  function sourceNote(key, text = "Shared CaracAL localStorage") { return make("div", { class: "pi-source", text: text + (key ? " · " + key : "") }); }
  function addStyle(panel) {
    panel.append(make("style", { text: `
      #${WINDOW_ID} *{box-sizing:border-box}#${WINDOW_ID}{font-family:var(--gx-font);color:var(--gx-text);background:var(--gx-bg);border:2px solid var(--gx-lime);border-radius:9px;box-shadow:0 0 30px color-mix(in srgb,var(--gx-lime) 22%,transparent)}
      #${WINDOW_ID} .pi-head{padding:8px 12px;display:flex;align-items:center;gap:8px;cursor:move;border-bottom:1px solid var(--gx-edge);background:linear-gradient(135deg,var(--gx-card),var(--gx-bg));user-select:none}#${WINDOW_ID} .pi-title{color:var(--gx-lime);font-size:16px;font-weight:bold;flex:1}#${WINDOW_ID} .pi-status{min-height:18px;padding:4px 12px;color:var(--gx-dim);font-size:10px;border-bottom:1px solid var(--gx-edge)}#${WINDOW_ID} .pi-content{height:calc(100% - 69px);overflow:auto;padding:10px 12px 14px}
      #${WINDOW_ID} .pi-body{color:var(--gx-text);font:12px var(--gx-font)}#${WINDOW_ID} .pi-headline{color:var(--gx-lime);font-size:16px;font-weight:bold;border-bottom:1px solid var(--gx-edge);padding-bottom:7px;margin-bottom:8px}#${WINDOW_ID} .pi-sub{color:var(--gx-dim);font-size:10px;line-height:1.4;margin-bottom:9px}#${WINDOW_ID} .pi-section{border-top:1px solid var(--gx-edge);padding-top:9px;margin-top:10px}#${WINDOW_ID} .pi-section-title{color:var(--gx-lime);font-size:13px;margin-bottom:6px}
      #${WINDOW_ID} .pi-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}#${WINDOW_ID} .pi-grid.two{grid-template-columns:repeat(2,minmax(0,1fr))}#${WINDOW_ID} .pi-card{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:7px;padding:8px;min-width:0}#${WINDOW_ID} .pi-metric{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;min-width:0}#${WINDOW_ID} .pi-label{color:var(--gx-dim);font-size:10px}#${WINDOW_ID} .pi-value{color:var(--gx-text);font-size:14px;font-weight:bold;overflow-wrap:anywhere;margin-top:2px}
      #${WINDOW_ID} .pi-current{background:var(--gx-tint);border:1px solid var(--gx-tint-edge);border-left:4px solid var(--gx-lime);border-radius:7px;padding:10px;margin:9px 0;overflow-wrap:anywhere}#${WINDOW_ID} .pi-current-label{color:var(--gx-lime);font-size:10px}#${WINDOW_ID} .pi-current-value{color:#fff;font-size:15px;font-weight:bold;margin-top:3px}#${WINDOW_ID} .pi-bar{height:18px;position:relative;background:var(--gx-bg);border:1px solid var(--gx-edge);margin-top:4px;overflow:hidden}#${WINDOW_ID} .pi-bar-fill{height:100%;position:absolute;left:0;top:0}#${WINDOW_ID} .pi-bar-text{position:absolute;z-index:1;left:0;right:0;top:1px;text-align:center;color:#fff;font-weight:bold;font-size:11px;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}
      #${WINDOW_ID} .pi-role{font-size:9px;padding:1px 4px;border-radius:3px;color:#fff;margin-left:4px}#${WINDOW_ID} .set-pane .booster-row.pi-form-grid{display:grid;grid-template-columns:minmax(120px,1.4fr) repeat(3,minmax(90px,1fr));gap:10px;align-items:center;margin-top:8px}#${WINDOW_ID} .booster-who small{display:block;color:var(--gx-dim)}#${WINDOW_ID} .pi-muted{color:var(--gx-dim);font-size:10px;line-height:1.4}#${WINDOW_ID} .pi-form-section{border-top:1px solid var(--gx-edge);padding-top:10px;margin-top:10px}#${WINDOW_ID} .pi-form-title{color:var(--gx-lime);font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}#${WINDOW_ID} .pi-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}#${WINDOW_ID} .pi-field{display:grid;grid-template-columns:minmax(0,1fr) 120px;gap:8px;align-items:center;color:#aaa;font-size:11px}#${WINDOW_ID} .pi-field.full{grid-column:1/-1}
       #${WINDOW_ID} input,#${WINDOW_ID} select,#${WINDOW_ID} textarea{background:var(--gx-card);color:#eee;border:1px solid var(--gx-edge);border-radius:4px;padding:5px 6px;font:11px var(--gx-font);max-width:100%}#${WINDOW_ID} input[type=checkbox]{width:18px;height:18px;accent-color:var(--gx-lime);justify-self:start}#${WINDOW_ID} textarea{width:100%;min-height:110px;resize:vertical}#${WINDOW_ID} .pi-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;padding-top:10px;border-top:1px solid var(--gx-edge)}#${WINDOW_ID} .pi-source{color:var(--gx-dim);font-size:9px;overflow-wrap:anywhere;margin-top:7px}#${WINDOW_ID} .pi-action-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;margin-top:8px}#${WINDOW_ID} .pi-action-grid button{padding:5px 2px}
       #${WINDOW_ID}.pi-native-window{background:var(--gx-bg);border-color:var(--gx-lime);border-radius:10px;box-shadow:0 0 30px color-mix(in srgb,var(--gx-lime) 25%,transparent);font-family:var(--gx-font)}
       #${WINDOW_ID}.pi-native-window .pi-head{padding:8px 12px;border-radius:8px 8px 0 0;background:linear-gradient(135deg,var(--gx-card),var(--gx-bg))}
       #${WINDOW_ID}.pi-native-window .pi-title{color:var(--gx-lime);font-size:16px}
       #${WINDOW_ID}.pi-native-window .pi-head button{padding:2px 6px;background:transparent;border-color:var(--gx-edge);color:#999;font-size:18px;line-height:1}
       #${WINDOW_ID}.pi-native-window .pi-status{font-size:10px;color:var(--gx-dim);border-bottom:1px solid var(--gx-edge)}
       #${WINDOW_ID}.pi-native-window .pi-content{padding:10px 12px 12px}
       #${WINDOW_ID}.pi-native-window .pi-body{font-size:11px}
       #${WINDOW_ID}.pi-native-window .pi-headline{display:none}
       #${WINDOW_ID}.pi-native-window .pi-form-section{margin-top:10px;padding-top:8px;border-top:1px solid var(--gx-edge)}
       #${WINDOW_ID}.pi-native-window .pi-form-title{color:var(--gx-lime);font-size:13px;text-transform:none;letter-spacing:0;margin-bottom:6px}
       #${WINDOW_ID}.pi-native-window .pi-form-grid{display:block}
       #${WINDOW_ID}.pi-native-window .pi-field{grid-template-columns:1fr 120px;margin:5px 0;color:#aaa;font-size:11px}
       #${WINDOW_ID}.pi-native-window .pi-field input[type=number]{width:88px;justify-self:start}
       #${WINDOW_ID}.pi-native-window .pi-field select{width:260px;justify-self:start}
       #${WINDOW_ID}.pi-native-window .pi-field.full{grid-column:auto}
       #${WINDOW_ID}.pi-native-window .pi-actions{margin:0 -12px -12px;padding:10px 12px;border-top:1px solid var(--gx-edge);background:var(--gx-bg)}
       #${WINDOW_ID}.pi-native-window .pi-source{margin-left:auto;max-width:55%;text-align:right}
       #${WINDOW_ID}.pi-control-menu-window{display:flex!important;flex-direction:column;resize:both!important}
       #${WINDOW_ID}.pi-control-menu-window .pi-refresh-control,#${WINDOW_ID}.pi-control-menu-window .pi-status{display:none}
       #${WINDOW_ID}.pi-control-menu-window .pi-content{height:auto;flex:1;min-height:0;overflow-y:auto}
       #${WINDOW_ID}.pi-control-menu-window .pi-actions{flex-shrink:0;align-items:center}
       #${WINDOW_ID}.pi-control-menu-window .pi-menu-status{margin-left:auto;color:#66dd66;font-size:10px;line-height:1.3;text-align:right}
       #${WINDOW_ID}.pi-companion-window .pi-refresh-control{display:none}
       #${WINDOW_ID}.pi-trio-options-window,#${WINDOW_ID}.pi-trio-hunt-window,#${WINDOW_ID}.pi-trio-hunt-menu-window,#${WINDOW_ID}.pi-trio-inventory-window,#${WINDOW_ID}.pi-trio-runtime-window,#${WINDOW_ID}.pi-trio-stats-window{display:flex;flex-direction:column}
       #${WINDOW_ID}.pi-trio-options-window .pi-content,#${WINDOW_ID}.pi-trio-hunt-window .pi-content,#${WINDOW_ID}.pi-trio-hunt-menu-window .pi-content,#${WINDOW_ID}.pi-trio-hunt-sub-window .pi-content,#${WINDOW_ID}.pi-trio-inventory-window .pi-content,#${WINDOW_ID}.pi-trio-runtime-window .pi-content,#${WINDOW_ID}.pi-trio-stats-window .pi-content{height:auto;flex:1;min-height:0;overflow:auto}
       #${WINDOW_ID}.pi-trio-options-window .pi-head,#${WINDOW_ID}.pi-trio-hunt-window .pi-head,#${WINDOW_ID}.pi-trio-hunt-menu-window .pi-head,#${WINDOW_ID}.pi-trio-stats-window .pi-head{background:linear-gradient(135deg,var(--gx-card),var(--gx-bg))}
       #${WINDOW_ID}.pi-trio-options-window .pi-title,#${WINDOW_ID}.pi-trio-hunt-window .pi-title,#${WINDOW_ID}.pi-trio-hunt-menu-window .pi-title,#${WINDOW_ID}.pi-trio-stats-window .pi-title{color:var(--gx-lime)}
       #${WINDOW_ID}.pi-trio-runtime-window{border-color:#8b6dcc;border-radius:10px;box-shadow:0 0 30px rgba(139,109,204,.25)}
       #${WINDOW_ID}.pi-trio-runtime-window .pi-head{background:linear-gradient(135deg,#292342,var(--gx-bg))}
       #${WINDOW_ID}.pi-trio-runtime-window .pi-title{color:#d4b9ff}
       #${WINDOW_ID}.pi-trio-inventory-window{border-color:#d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25)}
       #${WINDOW_ID}.pi-trio-inventory-window .pi-head{background:linear-gradient(135deg,#292111,var(--gx-bg))}
       #${WINDOW_ID}.pi-trio-inventory-window .pi-title{color:#f0c766}
        #${WINDOW_ID}.pi-trio-inventory-window .pi-content{padding:10px;overflow:auto}
        #${WINDOW_ID}.pi-trio-hunt-sub-window{background:var(--gx-bg);border:2px solid var(--gx-lime);border-radius:10px;box-shadow:0 0 30px rgba(142,241,255,.22);font-family:var(--gx-font);color:var(--gx-text);display:flex;flex-direction:column}
        #${WINDOW_ID}.pi-trio-hunt-sub-window .pi-head{padding:8px 12px;border-radius:8px 8px 0 0;background:linear-gradient(135deg,var(--gx-card),var(--gx-bg))}
        #${WINDOW_ID}.pi-trio-hunt-sub-window .pi-title{color:var(--gx-lime);font-size:16px}
        #${WINDOW_ID}.pi-trio-hunt-sub-window .pi-content{padding:10px 12px;overflow:auto;flex:1;min-height:0}
        #${WINDOW_ID}.pi-trio-hunt-sub-window .pi-refresh-control{display:none}
        #${WINDOW_ID} .pi-hunt-navigation{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px;margin:8px 0 12px}
        #${WINDOW_ID} .pi-hunt-navigation.pi-hunt-slots{grid-template-columns:repeat(3,minmax(0,1fr))}
        #${WINDOW_ID} .pi-hunt-nav{min-height:34px;text-align:left;white-space:normal}
        #${WINDOW_ID} .pi-hunt-menu-divider{border-top:1px solid var(--gx-edge);margin:8px 0}
        #${WINDOW_ID} .pi-hunt-menu-title{color:var(--gx-lime);font-size:13px;font-weight:bold;margin:12px 0 5px}
        #${WINDOW_ID} .pi-hunt-menu-footnote{color:#666;font-size:10px;line-height:1.35;margin-top:12px}
        #${WINDOW_ID} .pi-hunt-target-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px;margin-top:6px}
        #${WINDOW_ID} .pi-hunt-target-button{display:flex;align-items:center;gap:8px;min-width:0;min-height:56px;padding:5px 7px;white-space:normal}
        #${WINDOW_ID} .pi-hunt-target-avatar{display:flex;align-items:center;justify-content:center;flex:0 0 42px;width:42px;height:46px;overflow:hidden;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:4px;image-rendering:pixelated}
        #${WINDOW_ID} .pi-hunt-target-avatar img{max-width:none;max-height:none;image-rendering:pixelated}
        #${WINDOW_ID} .pi-hunt-target-copy{display:flex;flex-direction:column;gap:3px;min-width:0}
        #${WINDOW_ID} .pi-hunt-target-name{color:var(--gx-text);font-weight:bold;overflow-wrap:anywhere}
        #${WINDOW_ID} .pi-hunt-target-detail{color:var(--gx-dim);font-size:9px;line-height:1.35;overflow-wrap:anywhere}
        #${WINDOW_ID} .pi-hunt-target-active{color:var(--gx-lime);font-size:9px;font-weight:bold}
        #${WINDOW_ID} .pi-hunt-sub-actions{display:flex;justify-content:space-between;margin-bottom:10px}
        #${WINDOW_ID} .pi-hunt-drop-group{margin-top:8px;padding:6px 8px 4px;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:5px}
       #${WINDOW_ID} .pi-header-action{flex:none;padding:3px 7px;font:9px var(--gx-font)}
       #${WINDOW_ID} .pi-inventory-members{display:grid;grid-template-columns:repeat(3,minmax(270px,1fr));gap:10px;min-width:830px;width:max-content}
       #${WINDOW_ID} .pi-inventory-card{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:7px;padding:8px;min-width:270px}
       #${WINDOW_ID} .pi-inventory-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid var(--gx-edge);padding-bottom:6px;margin-bottom:7px;gap:6px}
       #${WINDOW_ID} .pi-inventory-status{display:flex;align-items:center;gap:5px}
       #${WINDOW_ID} .pi-inventory-grid{display:grid;grid-template-columns:repeat(6,42px);gap:0;justify-content:center}
       #${WINDOW_ID} .pi-inventory-slot{position:relative;width:42px;height:42px;min-height:42px;background:rgba(255,255,255,.035);border:2px solid #444;display:flex;justify-content:center;align-items:center;overflow:hidden;padding:0}
       #${WINDOW_ID} .pi-inventory-slot.has-item{background:#050505;border-color:#aaa875}
       #${WINDOW_ID} .pi-inventory-slot .pi-catalog-icon{width:36px;height:36px;min-width:36px;max-width:36px;min-height:36px;max-height:36px;image-rendering:pixelated}
        #${WINDOW_ID} .pi-inventory-slot .pi-catalog-icon img{max-width:100%;max-height:100%;image-rendering:pixelated}
       #${WINDOW_ID} .pi-inventory-slot .pi-item-quantity{position:absolute;right:1px;bottom:0;color:#fff;font:700 9px Arial,sans-serif;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}
       #${WINDOW_ID} .pi-inventory-slot .pi-item-level{position:absolute;left:1px;top:0;color:#ffe36b;font:700 9px Arial,sans-serif;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000}
       #${WINDOW_ID} .pi-inventory-gold{border-top:1px solid var(--gx-edge);color:#f0c766;font-size:17px;font-weight:bold;text-align:center;margin-top:7px;padding-top:6px}
       #${WINDOW_ID} .pi-inventory-empty{color:var(--gx-dim);text-align:center;padding:30px 8px;font-size:10px}
       #${WINDOW_ID} .pi-inventory-slot .pi-catalog-icon{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden}
       #${WINDOW_ID} .pi-runtime-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
       #${WINDOW_ID} .pi-runtime-intro{color:var(--gx-dim);font-size:10px;line-height:1.4;margin-bottom:8px}
       #${WINDOW_ID} .pi-runtime-card{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:8px;min-width:0}
       #${WINDOW_ID} .pi-runtime-card .pi-muted{font-size:9px;margin:4px 0}
       #${WINDOW_ID} .pi-runtime-buttons{display:flex;gap:5px;flex-wrap:wrap;margin-top:7px}
       #${WINDOW_ID} .pi-runtime-buttons button{flex:1;min-width:68px;padding:4px 5px;font:9px var(--gx-font)}
       #${WINDOW_ID} .pi-runtime-log{color:var(--gx-dim);font-size:10px;line-height:1.4;padding:4px 0;border-bottom:1px solid var(--gx-edge)}
       #${WINDOW_ID} .pi-options-action-buttons{display:grid;gap:7px;align-items:center}
       #${WINDOW_ID} .pi-join-warrior-row{display:grid;grid-template-columns:110px minmax(120px,1fr);gap:6px;align-items:center;margin:0}
       #${WINDOW_ID} .pi-join-warrior-row button{grid-column:1/-1;justify-self:start}
       #${WINDOW_ID}.pi-trio-options-window .pi-field select[data-join-warrior-member]{width:100%;justify-self:stretch}
       #${WINDOW_ID} .pi-trio-stats-body{font:10px var(--gx-font);color:var(--gx-text)}
       #${WINDOW_ID} .pi-stats-warning{background:#2a2113;border:1px solid #6b5520;border-radius:5px;padding:8px 10px;color:#e8c46a;font-size:11px;line-height:1.45;margin-bottom:9px}
       #${WINDOW_ID} .pi-stats-freshness{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;color:var(--gx-dim);font-size:10px;margin-bottom:8px}
       #${WINDOW_ID} .pi-stats-member-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin-bottom:8px}
       #${WINDOW_ID} .pi-stats-member{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:5px;padding:6px;min-width:0}
       #${WINDOW_ID} .pi-stats-member-name{font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .pi-stats-member-status{font-size:10px;margin-top:3px}
       #${WINDOW_ID} .pi-stats-tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px}
       #${WINDOW_ID} .pi-stats-graphs{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:8px}
       #${WINDOW_ID} .pi-stats-caption{color:var(--gx-dim);font-size:10px;margin-bottom:2px}
       #${WINDOW_ID} .pi-stats-no-series,#${WINDOW_ID} .pi-stats-no-data{color:var(--gx-dim);padding:8px 0;font-size:10px}
       #${WINDOW_ID} .pi-stats-no-series{text-align:center;padding:16px 0}
       #${WINDOW_ID} .pi-stats-lists{display:grid;grid-template-columns:1fr 1fr;gap:12px}
       #${WINDOW_ID} .pi-stats-name{color:var(--gx-text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .pi-stats-number{color:#fff;text-align:right;white-space:nowrap}
       #${WINDOW_ID} .pi-stats-share{color:var(--gx-dim);text-align:right}
       #${WINDOW_ID} .pi-stats-damage,#${WINDOW_ID} .pi-stats-measured{display:grid;grid-template-columns:minmax(130px,1fr) 60px 80px 65px;gap:3px 8px;align-items:center;font-size:10px;overflow-x:auto}
       #${WINDOW_ID} .pi-stats-measured{grid-template-columns:minmax(130px,1fr) 55px 72px 72px 72px}
       #${WINDOW_ID} .pi-stats-table-head{color:var(--gx-dim)}
       #${WINDOW_ID} .pi-stats-targets{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}
       #${WINDOW_ID} .pi-stats-targets>div{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:5px;padding:5px 8px;min-width:130px}
       #${WINDOW_ID} .pi-stats-targets strong{display:block;color:#fff;font-size:12px;margin-top:2px}
       #${WINDOW_ID} .pi-trio-stats-window{border-radius:8px;box-shadow:0 0 25px color-mix(in srgb,var(--gx-lime) 20%,transparent)}
       #${WINDOW_ID} .pi-trio-stats-window .pi-content{padding:10px 12px}
       #${WINDOW_ID} .pi-stats-tile{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:5px;padding:6px 8px;min-width:0}
       #${WINDOW_ID} .pi-stats-heading{color:var(--gx-lime);font-size:12px;font-weight:bold;border-bottom:1px solid var(--gx-edge);padding:9px 0 5px;margin-bottom:5px}
       #${WINDOW_ID} .pi-stats-toplist{display:grid;grid-template-columns:minmax(120px,1fr) 60px 46px;gap:3px 8px;font-size:10px;align-items:center}
       #${WINDOW_ID} .pi-stats-sparkline{display:block;max-width:100%;height:46px}
       #${WINDOW_ID}.pi-trio-graphs-window .pi-content{padding:12px}
       #${WINDOW_ID} .pi-trio-graphs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
       #${WINDOW_ID} .pi-trio-graph-card{background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:10px;min-width:0}
       #${WINDOW_ID} .pi-trio-graph-title{color:var(--gx-lime);font-size:11px;font-weight:bold;letter-spacing:.3px}
       #${WINDOW_ID} .pi-trio-graph-value{color:#fff;font-size:18px;font-weight:bold;margin-top:3px}
       #${WINDOW_ID} .pi-trio-graph-unit{color:var(--gx-dim);font-size:9px;margin-left:5px}
       #${WINDOW_ID} .pi-trio-graph-svg{display:block;width:100%;height:auto;margin-top:6px;overflow:visible}
       #${WINDOW_ID} .pi-trio-graph-empty{display:flex;align-items:center;justify-content:center;min-height:190px;color:var(--gx-dim);font-size:11px;text-align:center}
       #${WINDOW_ID} .pi-trio-graph-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-bottom:10px}
       #${WINDOW_ID} .pi-trio-graph-summary .pi-stats-tile{padding:8px}
       @media(max-width:760px){#${WINDOW_ID} .pi-trio-graphs{grid-template-columns:1fr}#${WINDOW_ID} .pi-trio-graph-summary{grid-template-columns:1fr 1fr}}
        #${WINDOW_ID} .pi-boss-tier{margin-top:5px;padding:4px 6px 5px;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:4px}
        #${WINDOW_ID} .pi-boss-tier-title{color:#d39bff;font-size:10px;font-weight:bold;text-transform:uppercase;letter-spacing:.2px}
       #${WINDOW_ID} .pi-boss-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:3px 6px;margin-top:3px}
       #${WINDOW_ID} .pi-boss-chip{display:flex;align-items:center;gap:5px;padding:3px 6px;border-radius:4px;cursor:pointer;font:10px var(--gx-font);line-height:1.3}
       #${WINDOW_ID} .pi-inventory-card{background:var(--gx-card);border:1px solid #d6a844;border-radius:8px;padding:8px;min-width:0}
       #${WINDOW_ID} .pi-inventory-head{display:flex;align-items:center;gap:7px;margin-bottom:6px;color:#ffd36a;font-weight:bold}
       #${WINDOW_ID} .pi-inventory-grid{display:grid;grid-template-columns:repeat(7,minmax(32px,1fr));gap:3px}
       #${WINDOW_ID} .pi-inventory-slot{min-height:42px;background:var(--gx-card);border:2px solid var(--gx-edge);display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;color:var(--gx-text);font-size:8px;overflow:hidden;padding:2px}
       #${WINDOW_ID} .pi-inventory-slot.has-item{border-color:#aaa875;color:#fff}
       #${WINDOW_ID} .pi-inventory-slot .pi-item-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
       #${WINDOW_ID}.pi-merchant-window{border-color:#d6a844;border-radius:10px;box-shadow:0 0 30px rgba(214,168,68,.25);background:var(--gx-bg)}
       #${WINDOW_ID}.pi-merchant-window .pi-head{padding:8px 12px;border-radius:8px 8px 0 0;background:linear-gradient(135deg,#292111,var(--gx-bg))}
       #${WINDOW_ID}.pi-merchant-window .pi-title{color:#f0c766;font-size:16px}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-head{display:flex;flex-direction:column;align-items:stretch;gap:6px}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-title-line{display:flex;justify-content:space-between;align-items:center;gap:8px}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-title-line .pi-title{flex:1}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-title-line button{background:transparent;border:0;color:#999;font-size:20px;line-height:18px;padding:0 4px}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-status{display:none}
       #${WINDOW_ID}.pi-merchant-dashboard-window .pi-content{height:calc(100% - 58px)}
       #${WINDOW_ID}.pi-merchant-dashboard-window .m-actions{margin:0;flex-wrap:nowrap}
       #${WINDOW_ID}.pi-merchant-window .pi-content{padding:0 10px 12px}
       #${WINDOW_ID} .m-body{padding:10px 0;color:var(--gx-text);font:12px var(--gx-font)}
       #${WINDOW_ID} .m-summary{display:grid;grid-template-columns:1.2fr .8fr;gap:8px;margin-bottom:9px}
       #${WINDOW_ID} .m-card{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:7px;padding:9px}
       #${WINDOW_ID} .m-current{background:var(--gx-tint);border:1px solid var(--gx-tint-edge);border-left:4px solid var(--gx-lime);border-radius:7px;padding:10px;margin:9px 0;overflow-wrap:anywhere}
       #${WINDOW_ID} .m-current-head{display:flex;justify-content:space-between;gap:8px;align-items:center;color:var(--gx-lime);font-size:11px}
       #${WINDOW_ID} .m-current-job{font-size:15px;font-weight:bold;color:#fff;margin:6px 0}
       #${WINDOW_ID} .m-current-step{font-size:12px;line-height:1.45;color:var(--gx-text)}
       #${WINDOW_ID} .m-current-time{font-size:10px;color:var(--gx-dim);margin-top:7px}
       #${WINDOW_ID} .m-name{color:#e8bb55;font-size:15px;font-weight:bold;margin-bottom:4px}
       #${WINDOW_ID} .m-muted{color:var(--gx-dim);font-size:10px}
       #${WINDOW_ID} .m-bar-label{font-size:10px;color:var(--gx-dim);margin-top:6px}
       #${WINDOW_ID} .m-bar-wrap{height:8px;background:var(--gx-bg);border-radius:4px;overflow:hidden;margin-top:2px}
       #${WINDOW_ID} .m-bar{height:100%;border-radius:4px}
       #${WINDOW_ID} .m-section{border-top:1px solid var(--gx-edge);padding-top:9px;margin-top:9px}
       #${WINDOW_ID} .m-title{color:var(--gx-lime);font-size:13px;margin-bottom:7px}
       #${WINDOW_ID} .m-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
       #${WINDOW_ID} .m-grid-two{grid-template-columns:repeat(2,minmax(0,1fr))}
       #${WINDOW_ID} .m-metric{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;min-width:0}
       #${WINDOW_ID} .m-label{color:var(--gx-dim);font-size:9px;text-transform:uppercase;letter-spacing:.4px}
       #${WINDOW_ID} .m-value{color:var(--gx-text);font-size:13px;font-weight:bold;margin-top:2px;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .m-detail{color:var(--gx-dim);font-size:9px;margin-top:2px}
       #${WINDOW_ID} .m-positive{color:#5bd46d}.m-negative{color:#ef6868}.m-neutral{color:var(--gx-text)}
       #${WINDOW_ID} .m-live{display:inline-block;width:7px;height:7px;border-radius:50%;background:#54d66a;box-shadow:0 0 6px #54d66a;margin-right:5px}
       #${WINDOW_ID} .m-actions{display:flex;flex-wrap:wrap;gap:4px;margin:0 0 9px}
       #${WINDOW_ID} .m-actions button{border-radius:4px;padding:3px 7px;cursor:pointer;font:10px var(--gx-font);white-space:nowrap}
       #${WINDOW_ID} .m-actions .m-config{background:#292342;color:#d4b9ff;border:1px solid #8b6dcc}
       #${WINDOW_ID} .m-actions .m-blue{background:var(--gx-tint);color:var(--gx-lime);border:1px solid var(--gx-tint-edge)}
       #${WINDOW_ID} .m-actions .m-gold{background:#3d3218;color:#ffe093;border:1px solid #d6a844}
       #${WINDOW_ID} .m-actions .m-green{background:#1a2f1a;color:#8eff8e;border:1px solid #44bb44}
       #${WINDOW_ID} .m-actions .m-purple{background:#2f2440;color:#e1c7ff;border:1px solid #a56dcc}
         #${WINDOW_ID} .m-log-entry{border-bottom:1px solid var(--gx-edge);padding:6px 2px;color:var(--gx-text);font-size:10px;line-height:1.35}
         #${WINDOW_ID} .m-log-meta{color:var(--gx-dim);font-size:9px;margin-bottom:2px}
         #${WINDOW_ID} .m3-body{padding:12px;color:var(--gx-text);font:11px var(--gx-font)}
         #${WINDOW_ID} .m3-section{border-top:1px solid var(--gx-edge);padding-top:10px;margin-top:10px}
         #${WINDOW_ID} .m3-section:first-child{border-top:0;margin-top:0}
         #${WINDOW_ID} .m3-title{color:var(--gx-lime);font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}
         #${WINDOW_ID} .m3-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
         #${WINDOW_ID} .m3-field{display:flex;flex-direction:column;gap:3px;color:var(--gx-dim)}
         #${WINDOW_ID} .m3-field input,#${WINDOW_ID} .m3-field select,#${WINDOW_ID} .m3-area{width:100%;background:var(--gx-card);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:4px;padding:5px;font:11px var(--gx-font)}
         #${WINDOW_ID} .m3-check{display:flex;align-items:center;gap:6px;color:var(--gx-text);padding:4px 0}
         #${WINDOW_ID} .m3-check input{accent-color:var(--gx-lime)}
         #${WINDOW_ID} .m3-area{min-height:72px;resize:vertical;margin-top:5px}
         #${WINDOW_ID} .m3-help{color:var(--gx-dim);font-size:9px;line-height:1.35;margin-top:4px}
         #${WINDOW_ID} .m3-actions{display:flex;flex-wrap:wrap;gap:8px;margin:12px -12px -12px;padding:10px 12px;border-top:1px solid var(--gx-edge);background:var(--gx-bg)}
         #${WINDOW_ID} .m3-actions button{font:11px var(--gx-font);border-radius:4px;padding:5px 10px;cursor:pointer}
         #${WINDOW_ID} .m3-actions .m3-primary{background:var(--gx-tint);color:var(--gx-lime);border:1px solid var(--gx-lime)}
          #${WINDOW_ID} .m3-actions .m3-secondary{background:var(--gx-card);color:var(--gx-text);border:1px solid var(--gx-edge)}
          #${WINDOW_ID} .pi-merchant-loot-window .pi-content{padding:0 10px 12px}
           #${WINDOW_ID} .pi-merchant-upgrade-window .pi-content{padding:0 10px 12px}
           #${WINDOW_ID} .m3-upgrade-body{padding:12px;color:var(--gx-text);font:11px var(--gx-font)}
           #${WINDOW_ID} .m3-upgrade-help{color:var(--gx-dim);font-size:10px;line-height:1.45;margin-bottom:10px}
           #${WINDOW_ID} .m3-upgrade-section{border-top:1px solid var(--gx-edge);padding-top:10px;margin-top:10px}
           #${WINDOW_ID} .m3-upgrade-title{color:var(--gx-lime);font-size:12px;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}
           #${WINDOW_ID} .m3-production-head,#${WINDOW_ID} .m3-production-row{display:grid;grid-template-columns:minmax(135px,1.4fr) 74px 86px 110px 105px 62px;gap:6px;align-items:center}
           #${WINDOW_ID} .m3-production-head{color:var(--gx-dim);text-transform:uppercase;font-size:9px;padding:0 0 5px}
           #${WINDOW_ID} .m3-production-row{padding:6px 0;border-top:1px solid var(--gx-edge)}
           #${WINDOW_ID} .m3-production-row input,#${WINDOW_ID} .m3-production-row select{width:100%;min-width:0;background:var(--gx-card);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:4px;padding:5px;font:10px var(--gx-font)}
           #${WINDOW_ID} .m3-production-row button{background:#3b1e27;color:#ff9eac;border:1px solid #c55a6b;border-radius:4px;padding:5px 4px;cursor:pointer;font:9px var(--gx-font)}
           #${WINDOW_ID} .m3-production-add{background:var(--gx-tint);color:var(--gx-lime);border:1px solid var(--gx-tint-edge);border-radius:4px;padding:6px 9px;cursor:pointer;font:10px var(--gx-font);margin-top:7px}
           #${WINDOW_ID} .m3-production-empty{color:var(--gx-dim);font-size:10px;padding:6px 0}
           @media(max-width:760px){#${WINDOW_ID} .m3-production-head,#${WINDOW_ID} .m3-production-row{grid-template-columns:minmax(115px,1.3fr) 58px 70px 88px 82px 56px;gap:4px}#${WINDOW_ID} .m3-production-row input,#${WINDOW_ID} .m3-production-row select{padding:4px 3px;font-size:9px}}
         #${WINDOW_ID} .merchant-log-body{padding:12px;color:var(--gx-text);font:11px var(--gx-font)}
         #${WINDOW_ID} .merchant-log-toolbar{display:grid;grid-template-columns:170px minmax(0,1fr) auto;gap:8px;align-items:center;margin-bottom:8px}
         #${WINDOW_ID} .merchant-log-toolbar select,#${WINDOW_ID} .merchant-log-toolbar input{width:100%;background:var(--gx-card);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:4px;padding:6px;font:11px var(--gx-font)}
         #${WINDOW_ID} .merchant-log-count{color:var(--gx-dim);white-space:nowrap;text-align:right}
         #${WINDOW_ID} .merchant-log-characters{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin:0 0 8px}
         #${WINDOW_ID} .merchant-log-character{background:var(--gx-card);color:var(--gx-dim);border:1px solid var(--gx-edge);border-radius:12px;padding:4px 9px;cursor:pointer;font:10px var(--gx-font);white-space:nowrap}
         #${WINDOW_ID} .merchant-log-character:hover{border-color:var(--gx-lime);color:var(--gx-lime)}
         #${WINDOW_ID} .merchant-log-character.active{background:var(--gx-tint);color:var(--gx-lime);border-color:var(--gx-lime)}
         #${WINDOW_ID} .merchant-log-list{border-top:1px solid var(--gx-edge)}
         #${WINDOW_ID} .merchant-log-row{display:grid;grid-template-columns:66px 92px minmax(0,1fr);gap:8px;align-items:start;padding:7px 9px;border-bottom:1px solid var(--gx-edge);font-size:11px;line-height:1.35}
         #${WINDOW_ID} .merchant-log-row:hover{background:var(--gx-card)}
         #${WINDOW_ID} .merchant-log-time{color:var(--gx-dim)}
         #${WINDOW_ID} .merchant-log-category{border:1px solid currentColor;border-radius:10px;padding:1px 6px;text-align:center;font-size:9px;text-transform:uppercase;white-space:nowrap}
         #${WINDOW_ID} .merchant-log-message{overflow-wrap:anywhere}
         #${WINDOW_ID} .merchant-log-empty{padding:12px;color:var(--gx-dim)}
         #${WINDOW_ID} .pi-merchant-config-window .pi-status,#${WINDOW_ID} .pi-merchant-log-window .pi-status{min-height:16px}
         #${WINDOW_ID} .pi-merchant-config-window .pi-content,#${WINDOW_ID} .pi-merchant-log-window .pi-content{padding:0 10px 12px}
         #${WINDOW_ID} .pi-merchant-config-window .pi-head,#${WINDOW_ID} .pi-merchant-log-window .pi-head{background:linear-gradient(135deg,#292111,var(--gx-bg))}
         #${WINDOW_ID} .pi-merchant-config-window .pi-title,#${WINDOW_ID} .pi-merchant-log-window .pi-title{color:#f0c766}
        #${WINDOW_ID} .m-server-row{display:flex;align-items:center;gap:7px;padding:7px 0;border-bottom:1px solid var(--gx-edge)}
        #${WINDOW_ID} .m-server-row select{flex:1;min-width:0}
        #${WINDOW_ID} .m-listing-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:7px}
        #${WINDOW_ID} .m-listing{display:grid;grid-template-columns:42px minmax(0,1fr);gap:8px;align-items:center;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;min-width:0}
        #${WINDOW_ID} .m-listing-icon{width:42px;height:42px;display:flex;align-items:center;justify-content:center;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:4px;overflow:hidden;color:var(--gx-lime);font-weight:bold;font-size:10px}
        #${WINDOW_ID} .m-listing-icon img{max-width:none;max-height:none;image-rendering:pixelated}
        #${WINDOW_ID} .m-listing-name{color:var(--gx-text);font-weight:bold;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #${WINDOW_ID} .m-listing-meta{color:#ffd36a;font-size:10px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #${WINDOW_ID} .m-listing-detail{color:var(--gx-dim);font-size:9px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #${WINDOW_ID} .mk{font:13px/1.4 system-ui,"Segoe UI",sans-serif;color:var(--gx-text);display:flex;flex-direction:column;gap:10px;height:100%;min-height:0;box-sizing:border-box}
        #${WINDOW_ID} .mk-dim{color:var(--gx-dim);font-size:11.5px}
        #${WINDOW_ID} .mk-gold{color:#ffd36a;font-weight:700;font-variant-numeric:tabular-nums}
        #${WINDOW_ID} .mk-bid{color:#4cc3ff;display:block;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums}
        #${WINDOW_ID} .mk-up{color:#6fe08d;font-size:11.5px;font-weight:600}
        #${WINDOW_ID} .mk-down{color:#ff7e96;font-size:11.5px;font-weight:600}
        #${WINDOW_ID} .mk-hero{display:flex;align-items:center;justify-content:space-between;gap:10px;background:linear-gradient(90deg,rgba(47,120,76,.26),rgba(20,25,38,.7));border:1px solid rgba(111,224,141,.28);border-left:3px solid #6fe08d;border-radius:6px;padding:8px 12px}
        #${WINDOW_ID} .mk-hero strong{color:#6fe08d;font-size:15px}
        #${WINDOW_ID} .mk-header-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
        #${WINDOW_ID} .mk-subtitle{color:var(--gx-dim);font-size:12px}
        #${WINDOW_ID} .mk-popup-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;background:linear-gradient(180deg,var(--gx-card),var(--gx-card));color:#a7f4ff;border:1px solid var(--gx-lime);border-radius:6px;cursor:pointer;font:700 11.5px system-ui,"Segoe UI",sans-serif;letter-spacing:.03em;white-space:nowrap;transition:filter .12s ease,border-color .12s ease}
        #${WINDOW_ID} .mk-popup-btn:hover{filter:brightness(1.12);border-color:var(--gx-lime)}
        #${WINDOW_ID} .mk-popup-btn .mk-badge{display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;border-radius:999px;background:#ffd36a;color:var(--gx-bg);font-size:10.5px;font-weight:800;font-variant-numeric:tabular-nums}
        #${WINDOW_ID} .mk-tabs{display:inline-flex;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:2px;gap:2px}
        #${WINDOW_ID} .mk-tabs button{background:transparent;color:var(--gx-dim);border:0;border-radius:4px;padding:5px 10px;cursor:pointer;font:600 11.5px system-ui,"Segoe UI",sans-serif;white-space:nowrap;transition:background .12s ease,color .12s ease}
        #${WINDOW_ID} .mk-tabs button:hover{color:var(--gx-text);background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
        #${WINDOW_ID} .mk-tabs button.is-active{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));color:var(--gx-lime);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gx-lime) 42%,transparent)}
        #${WINDOW_ID} .mk-tabs small{opacity:.72;margin-left:2px;font-weight:600}
        #${WINDOW_ID} .mk-bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:7px}
        #${WINDOW_ID} .mk-control{box-sizing:border-box;height:31px;padding:0 9px;background:var(--gx-bg);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:5px;font:12.5px system-ui,"Segoe UI",sans-serif;outline:none}
        #${WINDOW_ID} .mk-control:focus{border-color:var(--gx-lime);box-shadow:0 0 0 2px color-mix(in srgb,var(--gx-lime) 14%,transparent)}
        #${WINDOW_ID} input.mk-control{flex:1 1 180px;min-width:140px}
        #${WINDOW_ID} .mk-row{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;margin-top:5px}
        #${WINDOW_ID} .mk-row summary,#${WINDOW_ID} .mk-title{display:grid;grid-template-columns:42px minmax(0,1fr) auto;gap:10px;align-items:center;padding:7px 10px;cursor:pointer;list-style:none}
        #${WINDOW_ID} .mk-row summary::-webkit-details-marker{display:none}
        #${WINDOW_ID} .mk-title{padding:0;cursor:default}
        #${WINDOW_ID} .mk-row summary:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
        #${WINDOW_ID} .mk-name{min-width:0}
        #${WINDOW_ID} .mk-name strong{font-size:13px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#f2f4fb}
        #${WINDOW_ID} .mk-figure{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
        #${WINDOW_ID} .mk-both{padding:6px 10px 10px 60px;display:grid;gap:10px;border-top:1px solid var(--gx-edge);background:var(--gx-bg)}
        #${WINDOW_ID} .mk-offers{max-height:220px;overflow-y:auto;scrollbar-width:thin}
        #${WINDOW_ID} .mk-offer-head,#${WINDOW_ID} .mk-offer{display:grid;grid-template-columns:68px 80px minmax(84px,1fr) minmax(0,1fr) auto;gap:8px;align-items:center;padding:4px 4px;font-size:12px}
        #${WINDOW_ID} .mk-offer-head{color:var(--gx-dim);font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--gx-edge);padding-bottom:3px}
        #${WINDOW_ID} .mk-offer{border-top:1px solid var(--gx-edge)}
        #${WINDOW_ID} .mk-offer:first-of-type{border-top:0}
        #${WINDOW_ID} .mk-more{width:100%;margin-top:0;padding:8px;background:var(--gx-card);color:#b8c0dc;border:0;border-top:1px solid var(--gx-edge);cursor:pointer;font:600 12px system-ui,"Segoe UI",sans-serif}
        #${WINDOW_ID} .mk-more:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));color:#fff}
        #${WINDOW_ID} .mk-split{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:10px;align-items:stretch;flex:1 1 auto;min-height:0}
        #${WINDOW_ID} .mk-detail{display:flex;flex-direction:column;gap:10px;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:8px;padding:12px 14px;min-width:0;min-height:0;overflow-y:auto;scrollbar-width:thin}
        #${WINDOW_ID} .mk-detail-head{display:flex;align-items:center;gap:12px;padding-bottom:10px;border-bottom:1px solid var(--gx-edge)}
        #${WINDOW_ID} .mk-detail-head .m-listing-icon{width:48px;height:48px;flex:none;border-color:#3a4a68;background:var(--gx-bg);border-radius:6px}
        #${WINDOW_ID} .mk-detail-title{font-size:17px;font-weight:700;color:#f5f7ff;line-height:1.2}
        #${WINDOW_ID} .mk-chips{display:flex;flex-wrap:wrap;gap:5px;margin-top:4px;align-items:center}
        #${WINDOW_ID} .mk-chip{display:inline-flex;align-items:center;padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:600;background:var(--gx-card);color:#aeb6d2;border:1px solid var(--gx-edge);text-transform:capitalize}
        #${WINDOW_ID} .mk-chip.is-deal{background:rgba(111,224,141,.13);color:#7fe99c;border-color:rgba(111,224,141,.35)}
        #${WINDOW_ID} .mk-chip.is-high{background:rgba(255,126,150,.13);color:#ff94a8;border-color:rgba(255,126,150,.35)}
        #${WINDOW_ID} .mk-chip.is-none{background:var(--gx-card);color:var(--gx-dim);border-color:var(--gx-edge)}
        #${WINDOW_ID} .mk-levels{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
        #${WINDOW_ID} .mk-lvl{position:relative;min-width:30px;height:24px;padding:0 7px;background:var(--gx-bg);color:var(--gx-dim);border:1px solid var(--gx-edge);border-radius:4px;cursor:pointer;font:600 11px system-ui,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
        #${WINDOW_ID} .mk-lvl:hover{color:var(--gx-text);border-color:var(--gx-lime)}
        #${WINDOW_ID} .mk-lvl.is-active{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));color:var(--gx-lime);border-color:var(--gx-lime)}
        #${WINDOW_ID} .mk-lvl.has-data::after{content:"";position:absolute;top:2px;right:2px;width:4px;height:4px;border-radius:50%;background:#ff5fa8}
        #${WINDOW_ID} .mk-lvl.is-live::after{background:#6fe08d}
        #${WINDOW_ID} .mk-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
        #${WINDOW_ID} .mk-fact{background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:7px 9px;display:flex;flex-direction:column;gap:2px;min-width:0}
        #${WINDOW_ID} .mk-fact-label{font-size:10.5px;color:var(--gx-dim);text-transform:uppercase;letter-spacing:.04em}
        #${WINDOW_ID} .mk-fact-val{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--gx-text)}
        #${WINDOW_ID} .mk-fact-val.is-ask{color:#ff7db9}
        #${WINDOW_ID} .mk-fact-val.is-bid{color:#4cc3ff}
        #${WINDOW_ID} .mk-fact-val.is-gold{color:#ffd36a}
        #${WINDOW_ID} .mk-chart-wrap{position:relative;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:7px;padding:8px 10px 6px}
        #${WINDOW_ID} .mk-chart-top{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:4px;font-size:11px;color:var(--gx-dim)}
        #${WINDOW_ID} .mk-chart{display:block;width:100%}
        #${WINDOW_ID} .mk-chart-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:150px;color:var(--gx-dim);font-size:12.5px;text-align:center}
        #${WINDOW_ID} .mk-chart-empty strong{color:var(--gx-text);font-size:13px}
        #${WINDOW_ID} .mk-tooltip{position:absolute;pointer-events:none;z-index:3;display:none;min-width:136px;padding:6px 8px;background:rgba(12,15,26,.96);border:1px solid var(--gx-lime);border-radius:5px;box-shadow:0 6px 20px rgba(0,0,0,.45);font-size:11.5px;line-height:1.4;color:var(--gx-text)}
        #${WINDOW_ID} .mk-key{display:flex;align-items:center;gap:12px;font-size:11px;color:var(--gx-dim)}
        #${WINDOW_ID} .mk-key span{display:inline-flex;align-items:center;gap:5px}
        #${WINDOW_ID} .mk-key i{display:inline-block;width:10px;height:3px;border-radius:2px}
        #${WINDOW_ID} .mk-book{display:grid;gap:8px;border-top:1px solid var(--gx-edge);padding-top:10px}
        #${WINDOW_ID} .mk-book-box{background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:7px 9px}
        #${WINDOW_ID} .mk-book-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--gx-dim);margin-bottom:4px;display:flex;justify-content:space-between}
        #${WINDOW_ID} .mk-list-shell{display:flex;flex-direction:column;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:8px;min-width:0;min-height:0;overflow:hidden}
        #${WINDOW_ID} .mk-list-head{display:grid;grid-template-columns:36px minmax(0,1fr) 74px 72px;gap:8px;align-items:center;padding:6px 10px;background:var(--gx-bg);border-bottom:1px solid var(--gx-edge);color:var(--gx-dim);font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.06em}
        #${WINDOW_ID} .mk-list-head span:last-child{text-align:right}
        #${WINDOW_ID} .mk-list{flex:1 1 auto;min-height:0;overflow-y:auto;scrollbar-width:thin}
        #${WINDOW_ID} .mk-item{display:grid;grid-template-columns:36px minmax(0,1fr) 74px 72px;gap:8px;align-items:center;width:100%;padding:5px 10px;background:transparent;color:inherit;border:0;border-left:3px solid transparent;border-bottom:1px solid var(--gx-edge);text-align:left;cursor:pointer;font:inherit;transition:background .1s ease}
        #${WINDOW_ID} .mk-item:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
        #${WINDOW_ID} .mk-item.is-active{border-left-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
        #${WINDOW_ID} .mk-item .m-listing-icon{width:34px;height:34px;border-radius:4px;border-color:var(--gx-edge)}
        #${WINDOW_ID} .mk-item .mk-name strong{font-size:12.5px}
        #${WINDOW_ID} .mk-item .mk-dim,#${WINDOW_ID} .mk-item .mk-up,#${WINDOW_ID} .mk-item .mk-down{font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        #${WINDOW_ID} .mk-item .mk-chart{height:24px}
        #${WINDOW_ID} .mk-item.is-empty{opacity:.78}
        #${WINDOW_ID} .mk-item.is-empty:hover,#${WINDOW_ID} .mk-item.is-empty.is-active{opacity:1}
        #${WINDOW_ID} .mk-modal{position:absolute;inset:0;z-index:8;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(4,6,14,.82);backdrop-filter:blur(2px)}
        #${WINDOW_ID} .mk-modal-card{display:flex;flex-direction:column;width:min(860px,100%);max-height:100%;background:var(--gx-bg);border:1px solid var(--gx-lime);border-radius:9px;box-shadow:0 16px 48px rgba(0,0,0,.65),0 0 28px color-mix(in srgb,var(--gx-lime) 18%,transparent);overflow:hidden}
        #${WINDOW_ID} .mk-modal-head{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 14px;background:var(--gx-card);border-bottom:1px solid var(--gx-edge)}
        #${WINDOW_ID} .mk-modal-title{color:var(--gx-lime);font-size:14px;font-weight:700;letter-spacing:.02em}
        #${WINDOW_ID} .mk-modal-body{flex:1 1 auto;min-height:0;overflow-y:auto;padding:12px 14px;scrollbar-width:thin}
        #${WINDOW_ID} .mk{container:market / inline-size}
        #${WINDOW_ID} .mk-player{grid-template-columns:minmax(0,58fr) minmax(0,42fr)}
        #${WINDOW_ID} .mk-item.mk-choice{grid-template-columns:36px minmax(0,1fr) auto;padding:10px;box-sizing:border-box}
        #${WINDOW_ID} .mk-choice .mk-figure{max-width:112px;white-space:normal}
        #${WINDOW_ID} .mk-line,#${WINDOW_ID} .mk-toggle{display:flex;align-items:center;flex-wrap:wrap;gap:3px 7px}
        #${WINDOW_ID} .mk-toggle{accent-color:var(--gx-lime);font-size:12px;cursor:pointer;padding:5px 7px;border-radius:5px}
        #${WINDOW_ID} .mk-toggle:has(:checked){color:var(--gx-lime);background:var(--gx-tint)}
        #${WINDOW_ID} .mk-tabs{flex-wrap:wrap;align-self:flex-start}
        #${WINDOW_ID} .mk-chart-top,#${WINDOW_ID} .mk-key,#${WINDOW_ID} .mk-detail-head{flex-wrap:wrap}
        #${WINDOW_ID} .mk-detail>*{flex-shrink:0}
        #${WINDOW_ID} .mk-detail[hidden]{display:none}
        #${WINDOW_ID} .mk-detail-title,#${WINDOW_ID} .mk-fact-val{overflow-wrap:anywhere}
        #${WINDOW_ID} .mk-fact,#${WINDOW_ID} .mk-order{background:var(--gx-card)}
        #${WINDOW_ID} .mk-kpis .mk-fact{padding:10px 12px;justify-content:space-between}
        #${WINDOW_ID} .mk-kpis .mk-fact:first-child{background:rgba(57,204,138,.09);border-color:rgba(57,204,138,.38)}
        #${WINDOW_ID} .mk-kpis .mk-fact:first-child *{color:#67e4a7}
        #${WINDOW_ID} .mk-cart{box-sizing:border-box;width:min(620px,94vw);max-height:88dvh;overflow:auto;padding:16px;background:var(--gx-bg);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:10px;box-shadow:0 16px 60px #0009;font:13px/1.45 system-ui,sans-serif}
        #${WINDOW_ID} .mk-cart[open]{display:flex;flex-direction:column;gap:12px}
        #${WINDOW_ID} .mk-cart::backdrop{background:#050812aa}
        #${WINDOW_ID} .mk-cart-list{display:flex;flex-direction:column;gap:6px;overflow:auto;overscroll-behavior:contain}
        #${WINDOW_ID} .mk-cart-server{color:var(--gx-lime);padding:6px 2px}
        #${WINDOW_ID} .mk-cart-actions{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end}
        #${WINDOW_ID} .mk-cart .mk-order{flex-wrap:wrap}
        #${WINDOW_ID} .mk-cart .mk-name{min-width:125px}
        #${WINDOW_ID} .mk-cart button:disabled{opacity:.5}
        #${WINDOW_ID} .mk-order>.mk-cart-actions{max-width:120px}
        #${WINDOW_ID} .mk-orders{display:grid;gap:6px;min-width:0}
        #${WINDOW_ID} .mk-order,#${WINDOW_ID} .mk-warning{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border:1px solid var(--gx-edge);border-radius:7px;overflow-wrap:anywhere}
        #${WINDOW_ID} .mk-order button,#${WINDOW_ID} .mk-warning button{flex:none;white-space:nowrap}
        #${WINDOW_ID} .mk-order button:disabled{opacity:.55;cursor:not-allowed!important}
        #${WINDOW_ID} .mk-order .mk-ask{color:#ff7db9}
        #${WINDOW_ID} .mk-order .mk-dim{margin-top:3px}
        #${WINDOW_ID} .mk-summary .mk-chart{width:min(40%,150px);height:28px;min-width:32px}
        #${WINDOW_ID} .mk-clean,#${WINDOW_ID} .mk-warning{color:#ffd36a;background:#ffa30013;border:1px solid #ffa30052;font-size:11.5px}
        #${WINDOW_ID} .mk-clean{border-radius:10px;font:600 10px system-ui;padding:1px 5px}
        #${WINDOW_ID} .mk-foot{margin-top:auto;border-top:1px solid var(--gx-edge);padding-top:10px}
        #${WINDOW_ID} .mk :focus-visible{outline:2px solid var(--gx-lime);outline-offset:-2px}
        @container market (max-width:820px){
          #${WINDOW_ID} .mk-split{grid-template-columns:minmax(0,1fr);grid-template-rows:clamp(140px,30vh,320px) auto;overflow-y:auto;flex:1 0 280px}
          #${WINDOW_ID} .mk-detail{overflow:visible}
          #${WINDOW_ID} .mk-fact-val{font-size:13px}
        }
        @container market (max-width:440px){
          #${WINDOW_ID} .mk-facts{grid-template-columns:repeat(2,minmax(0,1fr))}
          #${WINDOW_ID} .mk-kpis .mk-fact:first-child{grid-column:1/-1}
          #${WINDOW_ID} .mk-list-head,#${WINDOW_ID} .mk-item{grid-template-columns:30px minmax(0,1fr) 60px;gap:5px;padding:6px}
          #${WINDOW_ID} .mk-list-head .mk-col-spark,#${WINDOW_ID} .mk-item .mk-chart{display:none}
          #${WINDOW_ID} .mk-detail{padding:9px}
          #${WINDOW_ID} .mk-tabs button{padding:5px 7px}
          #${WINDOW_ID} .mk-control{max-width:100%}
        }
        #${WINDOW_ID} .m-market-tabs{display:flex;gap:6px;margin:0 0 10px}
        #${WINDOW_ID} .m-market-tab{background:var(--gx-card);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:4px;padding:5px 10px;cursor:pointer;font:11px var(--gx-font)}
        #${WINDOW_ID} .m-market-tab.is-active{background:var(--gx-tint);color:var(--gx-lime);border-color:var(--gx-lime);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gx-lime) 16%,transparent)}
        #${WINDOW_ID}:is([data-pi-dashboard-id="merchant-market-trends"],[data-pi-dashboard-id="merchant-market"]) .m-body.mk{font:13px/1.45 system-ui,"Segoe UI",sans-serif;padding:10px 12px;height:100%;box-sizing:border-box;overflow:auto}
        @media(max-width:620px){#${WINDOW_ID} .m-trend-grid{grid-template-columns:1fr}#${WINDOW_ID} .m-trend-prices{grid-template-columns:repeat(2,minmax(0,1fr))}#${WINDOW_ID} .m-trend-chart-large{height:84px}#${WINDOW_ID} .m-trend-activity-chart{height:112px}}
        #${WINDOW_ID} .m-stand-empty{background:var(--gx-card);border:1px dashed var(--gx-edge);border-radius:6px;padding:12px;color:var(--gx-dim)}
        #${WINDOW_ID} .pi-catalog-toolbar{display:flex;gap:7px;align-items:center;margin-bottom:9px;flex-wrap:wrap}
       #${WINDOW_ID} .pi-catalog-toolbar input{flex:1;min-width:180px}
       #${WINDOW_ID} .pi-catalog-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:6px}
       #${WINDOW_ID} .pi-catalog-card{display:flex;flex-direction:column;align-items:center;min-width:0;text-align:center;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;cursor:pointer;color:var(--gx-text)}
       #${WINDOW_ID} .pi-catalog-card:hover{border-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
       #${WINDOW_ID} .pi-catalog-icon{height:44px;width:44px;display:flex;align-items:center;justify-content:center;color:var(--gx-lime);font-weight:bold;font-size:10px;overflow:hidden}
       #${WINDOW_ID} .pi-catalog-icon img{max-width:none;max-height:none;image-rendering:pixelated}
       #${WINDOW_ID} .pi-catalog-name{max-width:100%;margin-top:4px;color:var(--gx-text);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .gt-toolbar{display:flex;flex-direction:column;gap:6px;padding:8px 12px;background:var(--gx-bg);border-bottom:1px solid var(--gx-edge);flex-shrink:0}
       #${WINDOW_ID} .gt-row{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
       #${WINDOW_ID} .gt-label{color:var(--gx-dim);font:700 9.5px system-ui,"Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:.06em;margin-right:3px}
       #${WINDOW_ID} .gt-pill{border:1px solid var(--gx-edge);background:var(--gx-card);color:var(--gx-dim);border-radius:5px;padding:4px 9px;cursor:pointer;font:600 11px system-ui,"Segoe UI",sans-serif;transition:background .12s ease,border-color .12s ease,color .12s ease}
       #${WINDOW_ID} .gt-pill:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));color:var(--gx-text)}
       #${WINDOW_ID} .gt-toggle{margin-left:auto;display:inline-flex;align-items:center;gap:5px;color:var(--gx-dim);font:600 11px system-ui,"Segoe UI",sans-serif;cursor:pointer;user-select:none}
       #${WINDOW_ID} .gt-toggle input{accent-color:var(--gx-lime);cursor:pointer}
       #${WINDOW_ID} .gt-body{padding:10px 12px 14px;font:12px/1.4 system-ui,"Segoe UI",sans-serif;color:var(--gx-text)}
       #${WINDOW_ID} .gt-summary{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:8px;padding:9px 12px;margin-bottom:10px}
       #${WINDOW_ID} .gt-progress-wrap{flex:1 1 220px;min-width:180px}
       #${WINDOW_ID} .gt-progress-head{display:flex;justify-content:space-between;align-items:baseline;font-size:11.5px;margin-bottom:5px}
       #${WINDOW_ID} .gt-progress-bar{height:7px;border-radius:999px;background:var(--gx-card);overflow:hidden}
       #${WINDOW_ID} .gt-progress-fill{height:100%;border-radius:999px;transition:width .2s ease}
       #${WINDOW_ID} .gt-counts{display:flex;gap:6px;flex-wrap:wrap}
       #${WINDOW_ID} .gt-count-chip{display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:999px;font:700 10.5px system-ui,"Segoe UI",sans-serif;background:var(--gx-card);border:1px solid var(--gx-edge);color:var(--gx-text)}
       #${WINDOW_ID} .gt-count-chip.is-eq{background:rgba(52,211,153,.13);border-color:rgba(52,211,153,.38);color:#6ee7b7}
       #${WINDOW_ID} .gt-count-chip.is-bank{background:rgba(251,191,36,.13);border-color:rgba(251,191,36,.38);color:#fcd34d}
       #${WINDOW_ID} .gt-count-chip.is-miss{background:rgba(148,163,184,.1);border-color:rgba(148,163,184,.25);color:var(--gx-dim)}
       #${WINDOW_ID} .gt-note{margin-bottom:10px;padding:7px 10px;background:var(--gx-card);border-left:3px solid var(--gx-lime);border-radius:4px;color:var(--gx-text);font-size:11.5px;line-height:1.45}
       #${WINDOW_ID} .gt-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px}
       #${WINDOW_ID} .gt-card{display:flex;flex-direction:column;align-items:center;min-width:0;cursor:pointer;background:linear-gradient(155deg,var(--gx-card),var(--gx-bg));border:1px solid var(--gx-card);border-top:2px solid var(--gx-lime);border-radius:7px;padding:7px 6px 8px;text-align:center;color:inherit;font:inherit;appearance:none;transition:transform .1s ease,border-color .12s ease,background .12s ease}
       #${WINDOW_ID} .gt-card:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));transform:translateY(-1px)}
       #${WINDOW_ID} .gt-card-top{width:100%;display:flex;align-items:center;justify-content:space-between;gap:4px;margin-bottom:4px}
       #${WINDOW_ID} .gt-slot{color:var(--gx-dim);font:700 9px system-ui,"Segoe UI",sans-serif;letter-spacing:.05em;text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .gt-status{flex:none;padding:1px 5px;border-radius:4px;font:700 9px system-ui,"Segoe UI",sans-serif;letter-spacing:.02em;white-space:nowrap}
       #${WINDOW_ID} .gt-status.is-ready{background:rgba(52,211,153,.18);color:#6ee7b7;border:1px solid rgba(52,211,153,.4)}
       #${WINDOW_ID} .gt-status.is-low{background:rgba(251,191,36,.18);color:#fde68a;border:1px solid rgba(251,191,36,.42)}
       #${WINDOW_ID} .gt-status.is-bank{background:rgba(96,165,250,.16);color:#93c5fd;border:1px solid rgba(96,165,250,.38)}
       #${WINDOW_ID} .gt-status.is-miss{background:var(--gx-card);color:var(--gx-dim);border:1px solid var(--gx-edge)}
       #${WINDOW_ID} .gt-name{color:var(--gx-text);font:600 11px/1.25 system-ui,"Segoe UI",sans-serif;min-height:26px;display:flex;align-items:center;justify-content:center;overflow-wrap:anywhere;margin-top:3px}
       #${WINDOW_ID} .gt-stat{color:var(--gx-dim);font-size:9.5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
       #${WINDOW_ID} .gt-foot{display:flex;align-items:center;justify-content:center;gap:4px;margin-top:5px}
       #${WINDOW_ID} .gt-lvl{display:inline-block;padding:1px 5px;border-radius:4px;font:700 9.5px system-ui,"Segoe UI",sans-serif}
       #${WINDOW_ID} .gt-type{color:#6d7594;font:600 9px system-ui,"Segoe UI",sans-serif;text-transform:uppercase}
       #${WINDOW_ID} .gt-bottom{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;margin-top:12px;align-items:start}
       #${WINDOW_ID} .gt-panel{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:8px;padding:9px 10px}
       #${WINDOW_ID} .gt-panel-title{font:700 11px system-ui,"Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:.06em;margin-bottom:7px}
       #${WINDOW_ID} .gt-swaps{display:grid;grid-template-columns:repeat(auto-fill,minmax(84px,1fr));gap:5px}
       #${WINDOW_ID} .gt-swap{position:relative;display:flex;flex-direction:column;align-items:center;min-width:0;cursor:pointer;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:5px 4px;color:var(--gx-text);font:600 9.5px/1.2 system-ui,"Segoe UI",sans-serif;text-align:center;overflow-wrap:anywhere}
       #${WINDOW_ID} .gt-swap:hover{border-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
       #${WINDOW_ID} .gt-swap-dot{position:absolute;top:4px;right:4px;width:6px;height:6px;border-radius:50%}
       #${WINDOW_ID} .gt-scores{display:grid;grid-template-columns:auto 1fr auto;gap:5px 8px;align-items:center;font-size:10.5px;color:var(--gx-text)}
       #${WINDOW_ID} .gt-score-bar{height:6px;border-radius:999px;background:var(--gx-card);overflow:hidden}
       @media(max-width:680px){#${WINDOW_ID} .gt-grid{grid-template-columns:repeat(2,minmax(0,1fr))}#${WINDOW_ID} .gt-bottom{grid-template-columns:1fr}}
       #${WINDOW_ID}[data-pi-dashboard-id="bestiary"] .pi-content{padding:0;display:flex;flex-direction:column;overflow:hidden}
       #${WINDOW_ID} .bs-shell{display:flex;flex-direction:column;height:100%;min-height:0;font:12.5px/1.4 system-ui,"Segoe UI",sans-serif;color:var(--gx-text)}
       #${WINDOW_ID} .bs-top{display:flex;flex-direction:column;gap:7px;padding:10px 12px;background:var(--gx-bg);border-bottom:1px solid var(--gx-edge);flex-shrink:0}
       #${WINDOW_ID} .bs-search-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
       #${WINDOW_ID} .bs-input,#${WINDOW_ID} .bs-select{box-sizing:border-box;height:31px;padding:0 10px;background:var(--gx-bg);color:var(--gx-text);border:1px solid var(--gx-edge);border-radius:6px;font:12px system-ui,"Segoe UI",sans-serif;outline:none}
       #${WINDOW_ID} .bs-input{flex:1 1 200px;min-width:150px}
       #${WINDOW_ID} .bs-input:focus,#${WINDOW_ID} .bs-select:focus{border-color:var(--gx-lime);box-shadow:0 0 0 2px rgba(212,248,74,.14)}
       #${WINDOW_ID} .bs-chips{display:flex;align-items:center;gap:5px;flex-wrap:wrap}
       #${WINDOW_ID} .bs-chip{border:1px solid var(--gx-edge);background:var(--gx-card);color:var(--gx-dim);border-radius:999px;padding:3px 9px;cursor:pointer;font:600 11px system-ui,"Segoe UI",sans-serif;display:inline-flex;align-items:center;gap:5px}
       #${WINDOW_ID} .bs-chip:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));color:var(--gx-text)}
       #${WINDOW_ID} .bs-chip.is-active{background:var(--gx-lime);color:var(--gx-ink);border-color:var(--gx-lime)}
       #${WINDOW_ID} .bs-chip small{opacity:.78;font-variant-numeric:tabular-nums}
       #${WINDOW_ID} .bs-split{display:grid;grid-template-columns:minmax(240px,34%) minmax(0,1fr);flex:1 1 auto;min-height:0;overflow:hidden}
       #${WINDOW_ID} .bs-list{overflow-y:auto;border-right:1px solid var(--gx-edge);background:var(--gx-bg);scrollbar-width:thin}
       #${WINDOW_ID} .bs-row{display:grid;grid-template-columns:38px minmax(0,1fr) auto;gap:8px;align-items:center;width:100%;padding:7px 10px;background:transparent;border:0;border-left:3px solid transparent;border-bottom:1px solid var(--gx-edge);color:inherit;text-align:left;cursor:pointer;font:inherit}
       #${WINDOW_ID} .bs-row:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
       #${WINDOW_ID} .bs-row.is-active{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));border-left-color:var(--gx-lime)}
       #${WINDOW_ID} .bs-row .pi-catalog-icon{width:36px;height:36px}
       #${WINDOW_ID} .bs-row-name{color:#f2f4fb;font-weight:700;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .bs-row-meta{color:#8990ad;font-size:10.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
       #${WINDOW_ID} .bs-badge{display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;font:700 9.5px system-ui,"Segoe UI",sans-serif;letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
       #${WINDOW_ID} .bs-badge.is-boss{background:rgba(248,113,113,.16);color:#fca5a5;border:1px solid rgba(248,113,113,.38)}
       #${WINDOW_ID} .bs-badge.is-coop{background:rgba(192,132,252,.16);color:#d8b4fe;border:1px solid rgba(192,132,252,.38)}
       #${WINDOW_ID} .bs-badge.is-safe{background:rgba(52,211,153,.14);color:#6ee7b7;border:1px solid rgba(52,211,153,.35)}
       #${WINDOW_ID} .bs-badge.is-hunt{background:rgba(212,248,74,.14);color:var(--gx-lime);border:1px solid rgba(212,248,74,.38)}
       #${WINDOW_ID} .bs-detail{overflow-y:auto;padding:12px 14px;background:var(--gx-bg);display:flex;flex-direction:column;gap:12px;scrollbar-width:thin}
       #${WINDOW_ID} .bs-hero{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-bottom:10px;border-bottom:1px solid var(--gx-edge)}
       #${WINDOW_ID} .bs-hero-id{display:flex;align-items:center;gap:12px;min-width:0}
       #${WINDOW_ID} .bs-hero-avatar{width:54px;height:54px;border-radius:8px;background:var(--gx-bg);border:1px solid var(--gx-edge);display:flex;align-items:center;justify-content:center;flex:none}
       #${WINDOW_ID} .bs-hero-title{font-size:18px;font-weight:800;color:#f5f7ff;line-height:1.15}
       #${WINDOW_ID} .bs-hero-sub{display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:5px}
       #${WINDOW_ID} .bs-map-pill{padding:2px 7px;border-radius:999px;background:var(--gx-card);border:1px solid var(--gx-edge);color:#b5bdd9;font-size:10.5px;font-weight:600}
       #${WINDOW_ID} .bs-actions{display:flex;gap:6px;flex-wrap:wrap}
       #${WINDOW_ID} .bs-btn{border:1px solid var(--gx-edge);background:var(--gx-card);color:var(--gx-text);border-radius:6px;padding:6px 11px;cursor:pointer;font:700 11px system-ui,"Segoe UI",sans-serif;letter-spacing:.02em;white-space:nowrap}
       #${WINDOW_ID} .bs-btn:hover{background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card));border-color:var(--gx-lime)}
       #${WINDOW_ID} .bs-btn.is-primary{background:var(--gx-lime);color:var(--gx-ink);border-color:var(--gx-lime)}
       #${WINDOW_ID} .bs-btn.is-primary:hover{filter:brightness(1.06)}
       #${WINDOW_ID} .bs-stats{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px}
       #${WINDOW_ID} .bs-stat{background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;padding:7px 8px;min-width:0}
       #${WINDOW_ID} .bs-stat-k{color:var(--gx-dim);font:700 9.5px system-ui,"Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:.05em}
       #${WINDOW_ID} .bs-stat-v{color:#f2f4fb;font:700 13.5px system-ui,"Segoe UI",sans-serif;margin-top:2px;font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .bs-kpi-strip{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
       #${WINDOW_ID} .bs-kpi{background:linear-gradient(135deg,var(--gx-card),var(--gx-bg));border:1px solid var(--gx-card);border-radius:7px;padding:8px 10px}
       #${WINDOW_ID} .bs-kpi-v{font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;margin-top:2px}
       #${WINDOW_ID} .bs-sec-title{display:flex;justify-content:space-between;align-items:center;color:var(--gx-dim);font:700 11px system-ui,"Segoe UI",sans-serif;text-transform:uppercase;letter-spacing:.06em;margin-bottom:6px}
       #${WINDOW_ID} .bs-drops{display:flex;flex-direction:column;gap:5px}
       #${WINDOW_ID} .bs-drop-row{display:grid;grid-template-columns:36px minmax(0,1.2fr) minmax(110px,1fr) auto auto;gap:9px;align-items:center;padding:6px 9px;background:var(--gx-bg);border:1px solid var(--gx-edge);border-radius:6px;cursor:pointer;text-align:left;color:inherit;font:inherit}
       #${WINDOW_ID} .bs-drop-row:hover{border-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 12%,var(--gx-card))}
       #${WINDOW_ID} .bs-drop-row .pi-catalog-icon{width:34px;height:34px}
       #${WINDOW_ID} .bs-drop-bar-wrap{height:5px;border-radius:999px;background:var(--gx-card);overflow:hidden;margin-top:3px}
       #${WINDOW_ID} .bs-drop-bar{height:100%;border-radius:999px;background:linear-gradient(90deg,var(--gx-lime),var(--gx-lime))}
       #${WINDOW_ID} .bs-pol{padding:2px 7px;border-radius:4px;font:700 10px system-ui,"Segoe UI",sans-serif;text-transform:capitalize;white-space:nowrap}
       #${WINDOW_ID} .bs-pol.is-auto{background:color-mix(in srgb,var(--gx-lime) 14%,transparent);color:#7dd3fc;border:1px solid color-mix(in srgb,var(--gx-lime) 35%,transparent)}
       #${WINDOW_ID} .bs-pol.is-keep{background:rgba(52,211,153,.14);color:#6ee7b7;border:1px solid rgba(52,211,153,.35)}
       #${WINDOW_ID} .bs-pol.is-bank{background:rgba(251,191,36,.14);color:#fcd34d;border:1px solid rgba(251,191,36,.35)}
       #${WINDOW_ID} .bs-pol.is-sell{background:rgba(248,113,113,.14);color:#fca5a5;border:1px solid rgba(248,113,113,.35)}
       #${WINDOW_ID} .bs-pol.is-upgrade{background:rgba(96,165,250,.16);color:#93c5fd;border:1px solid rgba(96,165,250,.4)}
       @media(max-width:780px){#${WINDOW_ID} .bs-split{grid-template-columns:1fr;overflow-y:auto}#${WINDOW_ID} .bs-list{max-height:240px;border-right:0;border-bottom:1px solid var(--gx-edge)}#${WINDOW_ID} .bs-stats{grid-template-columns:repeat(3,minmax(0,1fr))}#${WINDOW_ID} .bs-kpi-strip{grid-template-columns:1fr}#${WINDOW_ID} .bs-drop-row{grid-template-columns:34px minmax(0,1fr) auto}}
       #${WINDOW_ID} .pi-catalog-meta{max-width:100%;color:var(--gx-dim);font-size:9px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID} .pi-catalog-detail{margin-top:9px;padding:9px;background:var(--gx-tint);border:1px solid var(--gx-tint-edge);border-radius:6px;line-height:1.45;overflow-wrap:anywhere}
        #${WINDOW_ID} .pi-skill-detail{position:sticky;bottom:0;z-index:4;background:var(--gx-card);box-shadow:0 -8px 18px rgba(3,4,12,.55)}
        #${WINDOW_ID} .pi-skill-detail-head{display:flex;align-items:flex-start;gap:9px;margin-bottom:7px}
        #${WINDOW_ID} .pi-skill-detail-title{flex:1;color:var(--gx-lime);font-size:14px;font-weight:bold}
       #${WINDOW_ID} .pi-catalog-modal{position:absolute;inset:0;z-index:6;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(3,4,12,.84)}
       #${WINDOW_ID} .pi-catalog-modal-card{width:min(820px,100%);max-height:100%;overflow:auto;background:var(--gx-bg);border:1px solid var(--gx-lime);border-radius:8px;box-shadow:0 0 28px color-mix(in srgb,var(--gx-lime) 28%,transparent);padding:12px}
       #${WINDOW_ID} .pi-catalog-modal-head{display:flex;align-items:flex-start;gap:9px;border-bottom:1px solid var(--gx-edge);padding-bottom:8px;margin-bottom:9px}
       #${WINDOW_ID} .pi-catalog-modal-title{flex:1;color:var(--gx-lime);font-size:15px;font-weight:bold;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-modal-close{flex:none}
       #${WINDOW_ID} .pi-catalog-stat-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 18px;margin-top:9px}
       #${WINDOW_ID} .pi-catalog-stat{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid var(--gx-edge);padding:5px 0;min-width:0}
       #${WINDOW_ID} .pi-catalog-stat-key{color:var(--gx-dim);text-transform:capitalize;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-stat-value{color:var(--gx-lime);font-family:var(--gx-font);text-align:right;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-explanation{margin-top:9px;padding:8px;background:var(--gx-tint);border-left:3px solid var(--gx-lime);color:var(--gx-text);line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-acquisition{margin-top:13px;padding-top:10px;border-top:1px solid var(--gx-edge)}
       #${WINDOW_ID} .pi-catalog-acquisition-title{color:var(--gx-lime);font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.06em}
       #${WINDOW_ID} .pi-catalog-acquisition-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:6px;margin-top:7px}
       #${WINDOW_ID} .pi-catalog-source-card{display:grid;grid-template-columns:38px minmax(0,1fr);gap:7px;align-items:start;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;min-width:0}
       #${WINDOW_ID} .pi-catalog-source-card .pi-catalog-icon{height:36px;width:36px}
       #${WINDOW_ID} .pi-catalog-source-name{color:var(--gx-text);font-size:11px;font-weight:bold;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-source-odds{color:var(--gx-lime);font-size:10px;margin-top:3px;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-source-meta{color:var(--gx-dim);font-size:9px;margin-top:3px;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-acquisition-note{color:var(--gx-dim);font-size:9px;margin-top:7px;line-height:1.4;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-catalog-recipe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:6px;margin-top:7px}
       #${WINDOW_ID} .pi-catalog-recipe-item{display:flex;align-items:center;gap:7px;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:5px;min-width:0}
       #${WINDOW_ID} .pi-catalog-recipe-item .pi-catalog-icon{height:30px;width:30px;flex:none}
       #${WINDOW_ID} .pi-catalog-recipe-name{color:var(--gx-text);font-size:10px;overflow-wrap:anywhere}
       @media(max-width:620px){#${WINDOW_ID} .pi-catalog-stat-grid{grid-template-columns:1fr}}
       #${WINDOW_ID} .pi-drop-modal{position:absolute;inset:0;z-index:5;display:flex;align-items:center;justify-content:center;padding:12px;background:rgba(3,4,12,.82)}
       #${WINDOW_ID} .pi-drop-modal-card{width:min(700px,100%);max-height:100%;overflow:auto;background:var(--gx-bg);border:1px solid var(--gx-lime);border-radius:8px;box-shadow:0 0 28px color-mix(in srgb,var(--gx-lime) 28%,transparent);padding:12px}
       #${WINDOW_ID} .pi-drop-modal-head{display:flex;align-items:flex-start;gap:9px;border-bottom:1px solid var(--gx-edge);padding-bottom:8px;margin-bottom:9px}
       #${WINDOW_ID} .pi-drop-modal-title{flex:1;color:var(--gx-lime);font-size:15px;font-weight:bold}
       #${WINDOW_ID} .pi-drop-modal-close{flex:none}
       #${WINDOW_ID} .pi-drop-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6px}
       #${WINDOW_ID} .pi-drop-card{display:grid;grid-template-columns:46px minmax(0,1fr);gap:7px;align-items:center;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:6px}
       #${WINDOW_ID} .pi-drop-card .pi-catalog-icon{height:42px;width:42px}
       #${WINDOW_ID} .pi-drop-name{color:var(--gx-text);font-size:11px;font-weight:bold;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-drop-id{color:var(--gx-dim);font-size:9px;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-drop-chance{color:var(--gx-lime);font-size:10px;margin-top:2px}
       #${WINDOW_ID} .pi-mail-list,#${WINDOW_ID} .pi-log-list{display:grid;gap:7px}
       #${WINDOW_ID} .pi-mail-card,#${WINDOW_ID} .pi-log-card{background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:9px;overflow-wrap:anywhere}
       #${WINDOW_ID} .pi-mail-head,#${WINDOW_ID} .pi-log-head{display:flex;justify-content:space-between;gap:8px;color:var(--gx-lime);font-size:10px}
       #${WINDOW_ID} .pi-mail-subject{color:#fff;font-weight:bold;margin:4px 0}
       #${WINDOW_ID} .pi-mail-message{color:var(--gx-text);white-space:pre-wrap;line-height:1.45}
       #${WINDOW_ID} .pi-mail-attachment{display:flex;align-items:center;gap:6px;margin-top:7px;color:#ffd36a}
       #${WINDOW_ID} .pi-class-block{border-top:1px solid var(--gx-edge);padding-top:8px;margin-top:9px}
       #${WINDOW_ID} .pi-class-title{color:#d39bff;font-size:12px;font-weight:bold;margin-bottom:6px}
        #${WINDOW_ID} .pi-bank-tab{border-top:1px solid var(--gx-edge);padding-top:8px;margin-top:8px}
        #${WINDOW_ID} .pi-bank-grid{display:grid;grid-template-columns:repeat(7,42px);grid-auto-rows:42px;gap:3px;margin-top:5px;justify-content:start}
        #${WINDOW_ID} .pi-bank-slot{position:relative;width:42px;height:42px;padding:0;background:var(--gx-bg);border:2px solid var(--gx-edge);border-radius:0;color:var(--gx-text);overflow:hidden;cursor:pointer}
        #${WINDOW_ID} .pi-bank-slot:disabled{cursor:default;opacity:.8}
        #${WINDOW_ID} .pi-bank-slot.has-item:hover,#${WINDOW_ID} .pi-bank-slot.has-item:focus-visible{border-color:var(--gx-lime);outline:none}
        #${WINDOW_ID} .pi-bank-slot-icon{position:absolute;inset:0;width:38px;height:38px;display:flex;align-items:center;justify-content:center;overflow:hidden;color:var(--gx-lime);font-weight:bold;font-size:9px}
        #${WINDOW_ID} .pi-bank-slot-icon img{max-width:none;max-height:none;width:auto;height:auto;image-rendering:pixelated}
        #${WINDOW_ID} .pi-bank-slot-quantity,#${WINDOW_ID} .pi-bank-slot-level{position:absolute;z-index:2;color:#fff;font:700 10px Arial,sans-serif;line-height:11px;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000;pointer-events:none}
        #${WINDOW_ID} .pi-bank-slot-quantity{right:1px;bottom:0}
        #${WINDOW_ID} .pi-bank-slot-level{left:1px;top:0;color:#ffe36b}
       #${WINDOW_ID} .pi-log-character{color:var(--gx-lime);font-size:12px;font-weight:bold;margin:8px 0 4px}
       @media(max-width:620px){#${WINDOW_ID} .m-grid,#${WINDOW_ID} .m-grid-two,#${WINDOW_ID} .m-summary{grid-template-columns:1fr}}
        @media(max-width:620px){#${WINDOW_ID} .pi-grid,#${WINDOW_ID} .pi-grid.two,#${WINDOW_ID} .pi-form-grid,#${WINDOW_ID} .m3-grid{grid-template-columns:1fr}#${WINDOW_ID} .pi-field.full{grid-column:auto}#${WINDOW_ID} .merchant-log-toolbar{grid-template-columns:1fr}#${WINDOW_ID} .merchant-log-count{text-align:left}}
      
          #${WINDOW_ID} .m3-loot-help{color:var(--gx-dim);font-size:9px;line-height:1.35;margin:5px 0 8px}
          #${WINDOW_ID} .m3-loot-io{display:none;flex:1 1 100%;gap:6px;flex-wrap:wrap;margin-top:2px}
          #${WINDOW_ID} .m3-loot-io.is-open{display:flex}
          #${WINDOW_ID} .m3-loot-io textarea{flex:1 1 100%;min-height:90px}
       html{--gx-lime:var(--clive-accent,#d4f84a);--gx-ink:var(--clive-accent-ink,#12150a);--gx-bg:var(--clive-window,#10131b);--gx-card:var(--clive-window-2,#181c28);--gx-line:rgba(148,163,196,.2);--gx-text:var(--clive-text,#eef1f8);--gx-dim:var(--clive-muted,#98a1b6);
         --gx-edge:color-mix(in srgb,var(--gx-text) 20%,transparent);--gx-tint:color-mix(in srgb,var(--gx-lime) 16%,var(--gx-bg));--gx-tint-edge:color-mix(in srgb,var(--gx-lime) 55%,transparent);--gx-font:Inter,system-ui,"Segoe UI",sans-serif;--gx-title:var(--clive-title,Inter,system-ui,"Segoe UI",sans-serif)}
       html[data-caracal-live-theme="crt"]{--gx-font:ui-monospace,"Cascadia Mono",Consolas,monospace}
       #${WINDOW_ID}.gx-window{
         display:flex;flex-direction:column;background:var(--gx-bg);color:var(--gx-text);border:1px solid rgba(148,163,196,.32);border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.62);font:14px/1.4 var(--gx-font)}
       #${WINDOW_ID}.pi-scales>*{zoom:var(--window-zoom,1)}
       #${WINDOW_ID}.gx-window .pi-title .gx-tip{display:inline-grid;place-items:center;width:18px;height:18px;margin-left:6px;border:1px solid var(--gx-dim);border-radius:50%;color:var(--gx-dim);font-size:12px;vertical-align:middle}
       #${WINDOW_ID}.gx-window .pi-head{flex-shrink:0;display:flex;align-items:center;gap:10px;padding:14px 18px;background:none;border-bottom:1px solid var(--gx-line)}
       #${WINDOW_ID}.gx-window .pi-title{flex:1;min-width:0;color:var(--gx-text);font:700 19px/1.2 var(--gx-font);letter-spacing:0;text-shadow:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID}.gx-window .gx-side{display:flex;gap:7px;align-items:center;flex-wrap:wrap;justify-content:flex-end}
       #${WINDOW_ID}.gx-window .pi-refresh-control{display:none!important}
       #${WINDOW_ID}.gx-window .pi-head>button:last-child{width:30px;height:30px;padding:0!important;background:transparent!important;color:#c9cfdd!important;border:1px solid transparent!important;border-radius:8px!important;font:20px/1 system-ui!important}
       #${WINDOW_ID}.gx-window .pi-head>button:last-child:hover{border-color:var(--gx-line)!important;color:#fff!important}
       #${WINDOW_ID}.gx-window .pi-status{flex-shrink:0;padding:7px 18px;font:13px system-ui,"Segoe UI",sans-serif;background:rgba(255,255,255,.04);border:0}
       #${WINDOW_ID}.gx-window .pi-content{flex:1;min-height:0;display:flex;flex-direction:column;padding:0;overflow:hidden;height:auto}
       #${WINDOW_ID}.gx-window .gx-top{flex-shrink:0;display:grid;gap:11px;padding:14px 18px 0}
       #${WINDOW_ID}.gx-window .gx-main{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:11px;padding:13px 18px 16px;scrollbar-width:thin;scrollbar-color:#4a5268 transparent}
       #${WINDOW_ID}.gx-window .gx-foot{flex-shrink:0;display:flex;flex-wrap:wrap;gap:8px 10px;align-items:center;padding:11px 18px;border-top:1px solid var(--gx-line);background:rgba(255,255,255,.025);color:var(--gx-dim);font-size:13px}
       #${WINDOW_ID}.gx-window .gx-foot b{color:var(--gx-text);font-weight:600}
       #${WINDOW_ID}.gx-window .gx-grow{flex:1}
       #${WINDOW_ID}.gx-window .gx-tabs{display:flex;gap:3px;padding:4px;border-radius:10px;background:rgba(148,163,196,.13);border:1px solid rgba(148,163,196,.1)}
       #${WINDOW_ID}.gx-window .gx-tabs>button{flex:1;padding:8px 10px;border:0;border-radius:7px;background:none;color:var(--gx-dim);font:600 14px/1.2 var(--gx-font);white-space:nowrap;cursor:pointer}
       #${WINDOW_ID}.gx-window .gx-tabs>button:hover{color:#fff}
       #${WINDOW_ID}.gx-window .gx-tabs>button.on{background:var(--gx-lime);color:var(--gx-ink)}
       #${WINDOW_ID}.gx-window .gx-tabs.dark>button{flex:0 1 auto;padding:7px 11px;font-size:13px}
       #${WINDOW_ID}.gx-window .gx-tabs.dark>button.on{background:var(--gx-bg);color:#fff}
       #${WINDOW_ID}.gx-window .gx-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:11px}
       #${WINDOW_ID}.gx-window .gx-stat{min-width:0;padding:11px 13px;background:var(--gx-card);border:1px solid var(--gx-line);border-radius:9px}
       #${WINDOW_ID}.gx-window .gx-stat>span{display:block;color:var(--gx-dim);font-size:12.5px}
       #${WINDOW_ID}.gx-window .gx-stat>strong{display:block;margin-top:3px;font:700 21px/1.2 ui-monospace,"Cascadia Mono",Consolas,monospace;overflow-wrap:anywhere}
       #${WINDOW_ID}.gx-window .gx-stat>strong.text{font:700 17px/1.3 var(--gx-font)}
       #${WINDOW_ID}.gx-window .gx-stat>small{display:block;margin-top:2px;color:var(--gx-dim);font-size:12px}
       #${WINDOW_ID}.gx-window .t-lime{color:var(--gx-lime)}#${WINDOW_ID}.gx-window .t-cyan{color:#22d3ee}#${WINDOW_ID}.gx-window .t-gold{color:#fbbf4a}#${WINDOW_ID}.gx-window .t-green{color:#4ade80}#${WINDOW_ID}.gx-window .t-red{color:#f87171}#${WINDOW_ID}.gx-window .t-dim{color:var(--gx-dim)}#${WINDOW_ID}.gx-window .t-purple{color:#c084fc}
       #${WINDOW_ID}.gx-window .gx-label{color:var(--gx-dim);font-size:13px}
       #${WINDOW_ID}.gx-window .gx-h{color:var(--gx-text);font-weight:700;font-size:14px;letter-spacing:.01em;text-transform:uppercase}
       #${WINDOW_ID}.gx-window .gx-card{padding:13px 15px;background:var(--gx-card);border:1px solid var(--gx-line);border-radius:10px;min-width:0}
       #${WINDOW_ID}.gx-window .gx-strip{padding:10px 13px;border-radius:8px;background:rgba(148,163,196,.12);font-size:14px;color:#c6cddc}
       #${WINDOW_ID}.gx-window .gx-strip b{color:var(--gx-lime);font-weight:600}
       #${WINDOW_ID}.gx-window .gx-item{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 13px;align-items:center;padding:10px 13px;background:var(--gx-card);border:1px solid var(--gx-line);border-radius:10px;color:inherit;font:inherit;text-align:left}
       #${WINDOW_ID}.gx-window button.gx-item{width:100%;cursor:pointer}#${WINDOW_ID}.gx-window button.gx-item:hover{border-color:rgba(148,163,196,.45)}
       #${WINDOW_ID}.gx-window .gx-item.now{border-color:#e8bd4b;background:linear-gradient(90deg,rgba(232,189,75,.16),rgba(232,189,75,.06))}
       #${WINDOW_ID}.gx-window .gx-item.pick{border-color:var(--gx-lime);background:linear-gradient(90deg,color-mix(in srgb,var(--gx-lime) 17%,transparent),color-mix(in srgb,var(--gx-lime) 7%,transparent))}
       #${WINDOW_ID}.gx-window .gx-item.off{opacity:.55}
       #${WINDOW_ID}.gx-window .gx-item .name{font-weight:600;font-size:15px;min-width:0;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID}.gx-window .gx-item small{display:block;color:var(--gx-dim);font-size:12.5px;font-weight:400}
       #${WINDOW_ID}.gx-window .gx-line{display:flex;flex-wrap:wrap;gap:6px 9px;align-items:center;min-width:0}
       #${WINDOW_ID}.gx-window .gx-pic{display:flex;align-items:center;justify-content:center;overflow:hidden;flex:none;color:var(--gx-dim);font-size:10px;font-weight:700;image-rendering:pixelated}
       #${WINDOW_ID}.gx-window .gx-pic .pi-catalog-icon{flex:none;margin:0;overflow:visible}
       #${WINDOW_ID}.gx-window .gx-pic .pi-catalog-icon>div{border-color:transparent!important;background:transparent!important}
       #${WINDOW_ID}.gx-window .gx-pic.box{border:1px solid var(--gx-line);border-radius:9px;background:rgba(148,163,196,.13)}
       #${WINDOW_ID}.gx-window .gx-pic .caracal-party-portrait{width:100%!important;height:100%!important;margin:0!important;background:none!important;border:0!important}
       #${WINDOW_ID}.gx-window .gx-pill{display:inline-flex;align-items:center;gap:6px;padding:3px 10px;border:1px solid var(--gx-line);border-radius:999px;background:rgba(148,163,196,.12);color:#cfd6e6;font:600 12.5px/1.35 var(--gx-font);white-space:nowrap}
       #${WINDOW_ID}.gx-window .gx-pill.sq{border-radius:6px;padding:2px 8px}
       #${WINDOW_ID}.gx-window .gx-pill.green{background:rgba(34,197,94,.2);border-color:rgba(74,222,128,.5);color:#6ee79b}#${WINDOW_ID}.gx-window .gx-pill.gold{background:rgba(234,179,8,.17);border-color:rgba(234,179,8,.55);color:#fbc84f}#${WINDOW_ID}.gx-window .gx-pill.red{background:rgba(239,68,68,.17);border-color:rgba(239,68,68,.5);color:#fb8585}#${WINDOW_ID}.gx-window .gx-pill.blue{background:rgba(59,130,246,.17);border-color:rgba(59,130,246,.5);color:#7db3ff}
       #${WINDOW_ID}.gx-window .gx-pill.lime{background:var(--gx-lime);border-color:var(--gx-lime);color:var(--gx-ink)}#${WINDOW_ID}.gx-window .gx-pill.full{background:#fbbf3b;border-color:#fbbf3b;color:#231a04}
       #${WINDOW_ID}.gx-window .gx-pill i{width:8px;height:8px;border-radius:50%;background:currentColor}
       #${WINDOW_ID}.gx-window button.gx-pill{cursor:pointer;font:600 12.5px/1.35 var(--gx-font)!important}
       #${WINDOW_ID}.gx-window .lp-row .gx-pill{justify-self:start}
       #${WINDOW_ID}.gx-window.pi-merchant-window .pi-title{text-transform:uppercase}
       #${WINDOW_ID}.gx-window .gx-bar{height:8px;border-radius:99px;background:rgba(148,163,196,.17);overflow:hidden}
       #${WINDOW_ID}.gx-window .gx-bar>i{display:block;height:100%;border-radius:99px;background:var(--gx-lime);transition:width .3s}
       #${WINDOW_ID}.gx-window .gx-bar.boss{background:#5c2626}
       #${WINDOW_ID}.gx-window .gx-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:9px 15px;border:1px solid rgba(148,163,196,.34);border-radius:8px;background:rgba(148,163,196,.1);color:var(--gx-text);font:600 14px/1.25 var(--gx-font);white-space:nowrap;cursor:pointer}
       #${WINDOW_ID}.gx-window .gx-btn:hover:not(:disabled){border-color:rgba(148,163,196,.7);background:rgba(148,163,196,.18)}
       #${WINDOW_ID}.gx-window .gx-btn.go{background:var(--gx-lime);border-color:var(--gx-lime);color:var(--gx-ink)}#${WINDOW_ID}.gx-window .gx-btn.go:hover:not(:disabled){filter:brightness(1.1);background:var(--gx-lime)}
       #${WINDOW_ID}.gx-window .gx-btn.small{padding:5px 11px;font-size:13px;border-radius:6px}
       #${WINDOW_ID}.gx-window .gx-btn:disabled{opacity:.42;cursor:default}
       #${WINDOW_ID}.gx-window .gx-btn.link{border-color:transparent;background:none;color:var(--gx-dim);padding-inline:8px}
       #${WINDOW_ID}.gx-window .gx-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}
       #${WINDOW_ID}.gx-window .gx-switch{display:inline-flex;align-items:center;gap:9px;padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;text-align:left}
       #${WINDOW_ID}.gx-window .gx-switch>i{flex:none;position:relative;width:36px;height:20px;border-radius:99px;background:rgba(148,163,196,.24);transition:background .15s}#${WINDOW_ID}.gx-window .gx-switch>i::after{content:"";position:absolute;left:2px;top:2px;width:16px;height:16px;border-radius:50%;background:#aab2c5;transition:left .15s}
       #${WINDOW_ID}.gx-window .gx-switch.on>i{background:#22c07a}#${WINDOW_ID}.gx-window .gx-switch.on>i::after{left:18px;background:#fff}
       #${WINDOW_ID}.gx-window .gx-select,#${WINDOW_ID}.gx-window .gx-input{box-sizing:border-box;padding:8px 11px;border:1px solid rgba(148,163,196,.3);border-radius:8px;background:rgba(5,7,12,.45);color:var(--gx-text);font:14px/1.3 var(--gx-font)}
       #${WINDOW_ID}.gx-window .gx-select option{background:var(--gx-card);color:#fff}
       #${WINDOW_ID}.gx-window .gx-select.small,#${WINDOW_ID}.gx-window .gx-input.small{padding:5px 8px;font-size:13px;border-radius:6px}
       #${WINDOW_ID}.gx-window .gx-check{flex:none;appearance:none;width:17px;height:17px;margin:0;border:1px solid #59627a;border-radius:4px;background:rgba(0,0,0,.3);cursor:pointer}
       #${WINDOW_ID}.gx-window .gx-check:checked{border-color:var(--gx-lime);background:var(--gx-lime) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3 8.5l3.2 3.2L13 5' fill='none' stroke='%23111' stroke-width='2.4'/%3E%3C/svg%3E")}
       #${WINDOW_ID}.gx-window .gx-area{display:block;width:100%;height:92px}#${WINDOW_ID}.gx-window .gx-area .g{stroke:rgba(148,163,196,.2)}#${WINDOW_ID}.gx-window .gx-area .l{fill:none;stroke:var(--gx-lime);stroke-width:2;vector-effect:non-scaling-stroke}#${WINDOW_ID}.gx-window .gx-area .a{fill:color-mix(in srgb,var(--gx-lime) 17%,transparent)}
       #${WINDOW_ID}.gx-window .gx-two{display:grid;grid-template-columns:minmax(0,.75fr) minmax(0,1fr);gap:12px;align-items:start}
       #${WINDOW_ID}.gx-window .gx-table{display:grid;align-items:stretch}
       #${WINDOW_ID}.gx-window .gx-table>*{display:flex;align-items:center;gap:7px;min-width:0;padding:7px 12px 7px 0;border-bottom:1px solid rgba(148,163,196,.1)}#${WINDOW_ID}.gx-window .gx-table>.th{color:var(--gx-dim);font-size:12px;text-transform:uppercase;letter-spacing:.04em}
       #${WINDOW_ID}.gx-window .pi-tb{padding:7px 12px!important;border-radius:7px!important;font:600 13px/1.25 var(--gx-font)!important;background:rgba(148,163,196,.1)!important;border-color:rgba(148,163,196,.34)!important;color:var(--gx-text)!important}
       #${WINDOW_ID}.gx-window .pi-tb-primary{background:var(--gx-lime)!important;border-color:var(--gx-lime)!important;color:var(--gx-ink)!important}#${WINDOW_ID}.gx-window .pi-tb-danger{color:#fb8585!important;border-color:rgba(239,68,68,.5)!important}
       #${WINDOW_ID}.gx-window>.pi-actions{padding:11px 18px;border-top:1px solid var(--gx-line);background:rgba(255,255,255,.025)}
       #${WINDOW_ID}.gx-window .m3-upgrade-body,#${WINDOW_ID}.gx-window .m3-upgrade-body *{font-family:var(--gx-font)!important}
       #${WINDOW_ID}.gx-window .m3-upgrade-body{padding:0!important;font-size:13px}
       #${WINDOW_ID}.gx-window .m3-upgrade-title{color:var(--gx-text)!important;font-size:14px!important;font-weight:700;text-transform:uppercase}
       #${WINDOW_ID}.gx-window .m3-upgrade-body [style*="font-size: 9px"],#${WINDOW_ID}.gx-window .m3-upgrade-body [style*="font-size: 10px"]{font-size:11.5px!important}#${WINDOW_ID}.gx-window .m3-upgrade-body [style*="font-size: 11px"]{font-size:13px!important}
       #${WINDOW_ID}.gx-window .m3-upgrade-body input:not([type=checkbox]),#${WINDOW_ID}.gx-window .m3-upgrade-body select{border-radius:6px!important;border-color:rgba(148,163,196,.3)!important;background:rgba(5,7,12,.45)!important;font-size:13px!important}
       #${WINDOW_ID}.gx-window .m3-upgrade-body .m3-production-head{font-size:11.5px;color:var(--gx-dim)}
       #${WINDOW_ID}.gx-window .pi-form-section{border:1px solid var(--gx-line);border-radius:10px;background:var(--gx-card);padding:12px 14px;margin:0 0 11px}#${WINDOW_ID}.gx-window .pi-form-title{color:var(--gx-text);font:700 14px var(--gx-font);margin-bottom:6px}
       #${WINDOW_ID}.gx-window .pi-field,#${WINDOW_ID}.gx-window .pi-field *{font-family:var(--gx-font)}#${WINDOW_ID}.gx-window .pi-field{font-size:13.5px;color:#d7dceb}
       #${WINDOW_ID}.gx-window input[type=checkbox]:not(.gx-check){accent-color:var(--gx-lime)}
       #${WINDOW_ID}.gx-window .lp-row,#${WINDOW_ID}.gx-window .lp-head{display:grid;grid-template-columns:20px 34px minmax(130px,1.25fr) minmax(110px,.9fr) 322px 132px;gap:10px;align-items:center;padding:6px 13px}
       #${WINDOW_ID}.gx-window .lp-row{border-top:1px solid rgba(148,163,196,.12);min-height:40px;content-visibility:auto;contain-intrinsic-size:auto 53px}
       #${WINDOW_ID}.gx-window .lp-head{position:sticky;top:0;z-index:2;background:color-mix(in srgb,var(--gx-card) 88%,#fff 5%);color:var(--gx-dim);font-size:12px;letter-spacing:.04em;text-transform:uppercase}
       #${WINDOW_ID}.gx-window .lp-row .name{font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .lp-row code{display:block;color:var(--gx-dim);font:12px ui-monospace,Consolas,monospace;overflow:hidden;text-overflow:ellipsis}
       #${WINDOW_ID}.gx-window .lp-row.edited .name::after{content:"";display:inline-block;width:7px;height:7px;margin-left:7px;border-radius:50%;background:#fbab3b;vertical-align:middle}
       #${WINDOW_ID}.gx-window .lp-list{border:1px solid var(--gx-line);border-radius:10px;background:var(--gx-card);overflow:clip}
       #${WINDOW_ID}.gx-window .st-item{flex-shrink:0}#${WINDOW_ID}.gx-window .lp-list>.st-pick{flex-shrink:0;border-radius:0;border-width:1px 0 0;text-align:left}#${WINDOW_ID}.gx-window .st-order{display:grid;gap:11px;flex-shrink:0;border-color:var(--gx-lime)}#${WINDOW_ID}.gx-window .st-two{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}#${WINDOW_ID}.gx-window .st-offers{display:grid;gap:5px;align-content:start;font-size:13px}
       #${WINDOW_ID}.gx-window .lp-new{flex-shrink:0;max-height:250px;overflow:auto;border:2px solid var(--gx-lime);border-radius:10px;background:color-mix(in srgb,var(--gx-lime) 11%,var(--gx-bg))}
       #${WINDOW_ID}.gx-window .lp-new>header{display:flex;align-items:center;gap:10px;padding:8px 13px;color:var(--gx-lime);font-weight:700}
       #${WINDOW_ID}.gx-window .lp-acts{display:flex;gap:6px}
       #${WINDOW_ID}.gx-window .lp-act{--c:#2dd4bf;padding:4px 9px;border:1px solid color-mix(in srgb,var(--c) 48%,transparent);border-radius:6px;background:color-mix(in srgb,var(--c) 13%,transparent);color:color-mix(in srgb,var(--c) 85%,#fff);font:600 13px/1.25 var(--gx-font);cursor:pointer}
       #${WINDOW_ID}.gx-window .lp-act.keep{--c:#10b981}#${WINDOW_ID}.gx-window .lp-act.bank{--c:#f59e0b}#${WINDOW_ID}.gx-window .lp-act.sell{--c:#ef4444}#${WINDOW_ID}.gx-window .lp-act.upgrade{--c:#3b82f6}
       #${WINDOW_ID}.gx-window .lp-act:hover{background:color-mix(in srgb,var(--c) 32%,transparent)}#${WINDOW_ID}.gx-window .lp-act.on{background:var(--c);border-color:var(--c);color:#fff}
       #${WINDOW_ID}.gx-window .lp-chip{padding:6px 11px;border:1px solid rgba(148,163,196,.28);border-radius:8px;background:rgba(148,163,196,.07);color:#cfd6e6;font:600 13.5px/1.3 var(--gx-font);cursor:pointer}
       #${WINDOW_ID}.gx-window .lp-chip b{margin-left:5px;padding:1px 7px;border-radius:99px;background:rgba(148,163,196,.2);color:#dfe4ef;font-weight:600}
       #${WINDOW_ID}.gx-window .lp-chip.auto{color:#4fd8c7}#${WINDOW_ID}.gx-window .lp-chip.keep{color:#34d399}#${WINDOW_ID}.gx-window .lp-chip.bank{color:#fbb23f}#${WINDOW_ID}.gx-window .lp-chip.sell{color:#fb7f7f}#${WINDOW_ID}.gx-window .lp-chip.upgrade{color:#79aefc}
       #${WINDOW_ID}.gx-window .lp-chip.on{border-color:var(--gx-lime);box-shadow:0 0 0 1px var(--gx-lime);color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 12%,transparent)}
       #${WINDOW_ID}.gx-window .ul-forge{display:flex;align-items:center;justify-content:center;gap:16px;padding:8px 0 4px}#${WINDOW_ID}.gx-window .ul-forge .to{position:relative;border:2px solid #f0c14b;box-shadow:0 0 18px rgba(240,193,75,.35)}
       #${WINDOW_ID}.gx-window .ul-forge .to>b{position:absolute;right:4px;bottom:4px;padding:1px 6px;border-radius:5px;border:1px solid #f0c14b;background:#1a1608;color:#ffd978;font-size:13px}
       #${WINDOW_ID}.gx-window .ul-forge>span{color:#f0c14b;font-size:30px;line-height:1}
       #${WINDOW_ID}.gx-window .gx-side .gx-switch{font:600 13px/1.2 var(--gx-font);color:var(--gx-text)}#${WINDOW_ID}.gx-window .gx-line-tabs{display:flex;gap:4px;border-bottom:1px solid var(--gx-line)}#${WINDOW_ID}.gx-window .gx-line-tabs>button{position:relative;padding:9px 12px 11px;border:0;background:none;color:var(--gx-dim);font:600 14px/1.2 var(--gx-font);white-space:nowrap;cursor:pointer}#${WINDOW_ID}.gx-window .gx-line-tabs>button:hover{color:var(--gx-text)}#${WINDOW_ID}.gx-window .gx-line-tabs>button.on{color:var(--gx-lime)}#${WINDOW_ID}.gx-window .gx-line-tabs>button.on::after{content:"";position:absolute;inset:auto 0 -1px;height:2px;border-radius:2px;background:var(--gx-lime)}
       #${WINDOW_ID}.gx-window .gx-line-tabs b{margin-left:6px;padding:1px 8px;border-radius:99px;background:rgba(148,163,196,.18);font-size:12px}#${WINDOW_ID}.gx-window .gx-line-tabs .on b{background:var(--gx-lime);color:var(--gx-ink)}
       #${WINDOW_ID}.gx-window .gx-chips{display:flex;flex-wrap:wrap;gap:3px;padding:3px;border:1px solid var(--gx-line);border-radius:9px;background:rgba(148,163,196,.08)}#${WINDOW_ID}.gx-window .gx-chips>button{padding:6px 10px;border:0;border-radius:6px;background:none;color:var(--gx-dim);font:600 13px/1.2 var(--gx-font);white-space:nowrap;cursor:pointer}#${WINDOW_ID}.gx-window .gx-chips>button.on{background:rgba(148,163,196,.26);color:var(--gx-text)}#${WINDOW_ID}.gx-window .gx-chips b{margin-left:6px;padding:1px 6px;border-radius:5px;background:rgba(148,163,196,.18);font-size:11.5px}
       #${WINDOW_ID}.gx-window [hidden]{display:none!important}
       #${WINDOW_ID}.gx-window .pt-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;flex-shrink:0}#${WINDOW_ID}.gx-window .pt-card{display:grid;gap:9px;align-content:start;padding:12px 13px;border:1px solid var(--gx-line);border-radius:9px;background:var(--gx-card)}#${WINDOW_ID}.gx-window .pt-card>span{color:var(--gx-dim);font-size:12px;font-weight:600;letter-spacing:.05em;text-transform:uppercase}#${WINDOW_ID}.gx-window .pt-card>small{color:var(--gx-dim);font-size:12.5px}#${WINDOW_ID}.gx-window .pt-card>small b{color:#fbbf4a;font-weight:600}
       #${WINDOW_ID}.gx-window .pt-field{display:flex;align-items:center;gap:6px;min-width:0;padding:0 11px;border:1px solid var(--gx-line);border-radius:7px;background:color-mix(in srgb,var(--gx-bg) 70%,#000 18%);color:var(--gx-dim);font-size:13px;white-space:nowrap}#${WINDOW_ID}.gx-window .pt-field:focus-within{border-color:var(--gx-lime)}#${WINDOW_ID}.gx-window .pt-field:has(input:disabled){opacity:.45}
       #${WINDOW_ID}.gx-window .pt-field input{flex:1;width:100%;min-width:0;padding:8px 0;border:0!important;outline:0;background:none!important;color:var(--gx-text);font:600 13.5px/1.2 var(--gx-font)}#${WINDOW_ID}.gx-window .pt-field input::placeholder{color:var(--gx-dim);font-weight:400;opacity:.85}#${WINDOW_ID}.gx-window .pt-field input::-webkit-inner-spin-button{display:none}
       #${WINDOW_ID}.gx-window .pt-last{display:flex;align-items:center;gap:9px;flex-shrink:0;padding:10px 13px;border:1px solid rgba(34,192,122,.45);border-radius:8px;background:rgba(34,192,122,.14);color:var(--gx-text);font-size:13.5px}#${WINDOW_ID}.gx-window .pt-last::before{content:"";flex:none;width:8px;height:8px;border-radius:50%;background:#34d399}#${WINDOW_ID}.gx-window .pt-last>span{flex:1;min-width:0}#${WINDOW_ID}.gx-window .pt-last b{color:#34d399}#${WINDOW_ID}.gx-window .pt-last button{border:0;background:none;color:#34d399;font:600 13.5px var(--gx-font);cursor:pointer;white-space:nowrap}
       #${WINDOW_ID}.gx-window .pt-find{display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:10px;align-items:center;flex-shrink:0}#${WINDOW_ID}.gx-window .pt-find .gx-btn{border-color:var(--gx-lime);color:var(--gx-lime);background:none}
       #${WINDOW_ID}.gx-window .pt-more{flex-shrink:0;max-height:210px;overflow:auto;border:1px solid var(--gx-lime);border-radius:9px;background:var(--gx-card)}#${WINDOW_ID}.gx-window .pt-more>button{display:flex;align-items:center;gap:10px;width:100%;padding:6px 12px;border:0;border-bottom:1px solid var(--gx-line);background:none;color:var(--gx-text);font:600 13.5px var(--gx-font);text-align:left;cursor:pointer;content-visibility:auto;contain-intrinsic-size:auto 41px}#${WINDOW_ID}.gx-window .pt-more>button:hover{background:color-mix(in srgb,var(--gx-lime) 14%,transparent)}#${WINDOW_ID}.gx-window .pt-more small{flex:1;color:var(--gx-dim);font-weight:400}#${WINDOW_ID}.gx-window .pt-more i{color:var(--gx-lime);font-style:normal}
       #${WINDOW_ID}.gx-window .pt-list{flex-shrink:0;border:1px solid var(--gx-line);border-radius:10px;overflow:clip;background:var(--gx-card)}#${WINDOW_ID}.gx-window .pt-row{display:grid;grid-template-columns:36px minmax(120px,1fr) 142px 152px 92px 32px;gap:11px;align-items:center;padding:7px 12px;border-bottom:1px solid var(--gx-line);border-left:3px solid transparent}#${WINDOW_ID}.gx-window .pt-row:last-child{border-bottom:0}#${WINDOW_ID}.gx-window .pt-row.is-always{border-left-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 13%,transparent)}#${WINDOW_ID}.gx-window .pt-row strong{display:block;overflow:hidden;font-size:14.5px;font-weight:600;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .pt-row small{color:var(--gx-dim);font-size:12.5px}#${WINDOW_ID}.gx-window .pt-row .gx-switch{font-size:13px}#${WINDOW_ID}.gx-window .pt-row .gx-switch.on>i{background:var(--gx-lime)}
       #${WINDOW_ID}.gx-window .pt-bin{width:30px;height:30px;padding:0;border:0;border-radius:7px;background:none;color:var(--gx-dim);font-size:15px;cursor:pointer}#${WINDOW_ID}.gx-window .pt-bin:hover{background:rgba(239,68,68,.18);color:#fb8585}
       #${WINDOW_ID}.gx-window .pt-log{display:grid;gap:3px;flex-shrink:0;padding:9px 13px;border:1px solid var(--gx-line);border-left:3px solid var(--gx-dim);border-radius:8px;background:var(--gx-card);font-size:13.5px;content-visibility:auto;contain-intrinsic-size:auto 62px}#${WINDOW_ID}.gx-window .pt-log.ok{border-left-color:#34d399;background:color-mix(in srgb,#34d399 9%,var(--gx-card))}#${WINDOW_ID}.gx-window .pt-log.error{border-left-color:#f87171}#${WINDOW_ID}.gx-window .pt-log.warn{border-left-color:#fbbf4a}#${WINDOW_ID}.gx-window .pt-log.event{border-left-color:var(--gx-lime)}#${WINDOW_ID}.gx-window .pt-log.quiet{color:var(--gx-dim)}#${WINDOW_ID}.gx-window .pt-log small{color:var(--gx-dim);font-size:12.5px;overflow-wrap:anywhere}#${WINDOW_ID}.gx-window .pt-log small.ok{color:#6ee7b7}#${WINDOW_ID}.gx-window .pt-log small.error{color:#fb8585}#${WINDOW_ID}.gx-window .pt-log small.warn{color:#fbc84f}
       @media(max-width:760px){#${WINDOW_ID}.gx-window .pt-cards{grid-template-columns:1fr}#${WINDOW_ID}.gx-window .pt-find{grid-template-columns:minmax(0,1fr) auto}#${WINDOW_ID}.gx-window .pt-row{grid-template-columns:36px minmax(0,1fr) 32px}#${WINDOW_ID}.gx-window .pt-row>:nth-child(n+3):nth-child(-n+5){grid-column:2}#${WINDOW_ID}.gx-window .pt-row>.pt-bin{grid-area:1/3}}
       #${WINDOW_ID}.gx-window .wm-chips{display:flex;flex-wrap:wrap;gap:7px;padding-bottom:12px;border-bottom:1px solid var(--gx-line)}#${WINDOW_ID}.gx-window .wm-chips>button{padding:7px 13px;border:1px solid var(--gx-line);border-radius:99px;background:rgba(148,163,196,.12);color:var(--gx-dim);font:600 13px/1.2 var(--gx-font);cursor:pointer}#${WINDOW_ID}.gx-window .wm-chips>button.on{border-color:var(--gx-lime);background:var(--gx-lime);color:var(--gx-ink)}
       #${WINDOW_ID}.gx-window .wm-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(210px,28%);flex:1;min-height:0}#${WINDOW_ID}.gx-window .wm-map{position:relative;min-width:0;min-height:260px;margin:13px 0 14px 18px;border:1px solid var(--gx-line);border-radius:9px;overflow:hidden;background:#0b1116}#${WINDOW_ID}.gx-window .wm-map>canvas{position:absolute;inset:0;width:100%;height:100%;display:block}
       #${WINDOW_ID}.gx-window .wm-float{position:absolute;z-index:1;display:flex;gap:4px;align-items:center;padding:4px;border-radius:8px;background:rgba(13,16,25,.84);color:#dfe4ef;font-size:12.5px;box-shadow:0 2px 10px rgba(0,0,0,.4)}#${WINDOW_ID}.gx-window .wm-float>button{padding:5px 9px;border:0;border-radius:6px;background:rgba(148,163,196,.17);color:#b9c1d3;font:600 12.5px/1.25 var(--gx-font);cursor:pointer}#${WINDOW_ID}.gx-window .wm-float>button.on{color:#fff;background:rgba(148,163,196,.36)}#${WINDOW_ID}.gx-window .wm-float>button.go{background:var(--gx-lime);color:var(--gx-ink)}#${WINDOW_ID}.gx-window .wm-float>b{min-width:44px;text-align:center}#${WINDOW_ID}.gx-window .wm-float.tl{left:9px;top:9px}#${WINDOW_ID}.gx-window .wm-float.tr{right:9px;top:9px}#${WINDOW_ID}.gx-window .wm-float.bl{left:9px;bottom:9px;padding:6px 11px;color:#a7b0c4;pointer-events:none}#${WINDOW_ID}.gx-window .wm-float.bl b{color:#fff;font-weight:600}
       #${WINDOW_ID}.gx-window .wm-side{display:flex;flex-direction:column;gap:7px;min-height:0;overflow:auto;padding:14px 16px 14px 14px;scrollbar-width:thin;scrollbar-color:#4a5268 transparent}#${WINDOW_ID}.gx-window .wm-side h4{margin:3px 0 1px;color:var(--gx-dim);font:600 12px/1.3 var(--gx-font);letter-spacing:.05em;text-transform:uppercase}#${WINDOW_ID}.gx-window .wm-side h4:not(:first-child){margin-top:10px}
       #${WINDOW_ID}.gx-window .wm-spot{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:1px 8px;align-items:center;flex-shrink:0;width:100%;padding:8px 11px;border:1px solid var(--gx-line);border-radius:8px;background:var(--gx-card);color:var(--gx-text);font:600 13.5px/1.35 var(--gx-font);text-align:left;cursor:pointer}#${WINDOW_ID}.gx-window .wm-spot:hover{border-color:rgba(148,163,196,.55)}#${WINDOW_ID}.gx-window .wm-spot.pick{border-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 13%,var(--gx-card))}#${WINDOW_ID}.gx-window .wm-spot>i{width:8px;height:8px;border-radius:50%;background:var(--c)}#${WINDOW_ID}.gx-window .wm-spot>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .wm-spot>small{grid-column:2/-1;color:var(--gx-dim);font-size:12px;font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .wm-spot>code{color:var(--gx-dim);font:11.5px ui-monospace,Consolas,monospace}#${WINDOW_ID}.gx-window .wm-spot.zone{grid-template-columns:minmax(0,1fr) auto}#${WINDOW_ID}.gx-window .wm-spot.zone>small{grid-column:1/-1}
       @media(max-width:760px){#${WINDOW_ID}.gx-window .wm-main{grid-template-columns:1fr;overflow:auto}#${WINDOW_ID}.gx-window .wm-map{margin:12px;min-height:46vh}}
       #${WINDOW_ID}.gx-window .gl-cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:13px;align-items:start}#${WINDOW_ID}.gx-window .gl-col{display:grid;gap:6px;min-width:0;padding:11px;border:1px solid var(--gx-line);border-top:3px solid var(--c);border-radius:10px;background:linear-gradient(color-mix(in srgb,var(--c) 9%,var(--gx-card)),var(--gx-card) 74px)}#${WINDOW_ID}.gx-window .gl-who{display:flex;align-items:center;gap:9px;min-width:0}#${WINDOW_ID}.gx-window .gl-who div{min-width:0}#${WINDOW_ID}.gx-window .gl-who strong{display:block;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .gl-who small{color:var(--gx-dim);font-size:12.5px}
       #${WINDOW_ID}.gx-window .gl-facts{display:grid;grid-template-columns:repeat(3,auto);justify-content:space-between;gap:2px 8px;padding:7px 9px;margin-bottom:3px;border:1px solid var(--gx-line);border-radius:7px;background:color-mix(in srgb,var(--gx-bg) 55%,transparent);font:11.5px/1.45 ui-monospace,"Cascadia Mono",Consolas,monospace;color:var(--gx-dim)}#${WINDOW_ID}.gx-window .gl-facts b{color:var(--gx-text);font-weight:600}
       #${WINDOW_ID}.gx-window .gl-slot{display:grid;grid-template-columns:26px minmax(0,1fr) auto auto;gap:6px;align-items:center;min-height:26px;padding:4px 8px;border:1px solid var(--gx-line);border-radius:7px;background:color-mix(in srgb,var(--gx-bg) 45%,transparent);font-size:13px}#${WINDOW_ID}.gx-window .gl-slot>span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .gl-slot.none{border-style:dashed;color:var(--gx-dim);opacity:.75}#${WINDOW_ID}.gx-window .gl-slot.gap{border-color:#fbbf4a;background:rgba(251,191,74,.1)}#${WINDOW_ID}.gx-window .gl-slot>small{grid-column:2/-1;margin-top:-3px;color:#fbbf4a;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID}.gx-window .gl-stat{padding:1px 6px;border-radius:5px;background:rgba(148,163,196,.17);color:var(--gx-dim);font-size:11px;text-transform:uppercase}
       #${WINDOW_ID}.gx-window .gl-plus{--c:#8b93a8;padding:1px 6px;border:1px solid color-mix(in srgb,var(--c) 70%,transparent);border-radius:5px;background:color-mix(in srgb,var(--c) 18%,transparent);color:color-mix(in srgb,var(--c) 82%,var(--gx-text));font:600 12px/1.35 ui-monospace,Consolas,monospace}
       #${WINDOW_ID}.gx-window .ev-live{display:inline-block;width:7px;height:7px;margin-right:7px;border-radius:50%;background:#34d399;vertical-align:1px}#${WINDOW_ID}.gx-window .ev-page{display:grid;gap:13px;align-content:start;flex-shrink:0}#${WINDOW_ID}.gx-window .ev-head{display:flex;gap:14px;align-items:flex-start}#${WINDOW_ID}.gx-window .ev-head>div{min-width:0}#${WINDOW_ID}.gx-window .ev-icon{font-size:30px;line-height:1.1}#${WINDOW_ID}.gx-window .ev-head strong{font-size:18px}#${WINDOW_ID}.gx-window .ev-head p{margin:5px 0 0;color:var(--gx-dim);font-size:13.5px;line-height:1.45}
       #${WINDOW_ID}.gx-window .ev-items{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:9px}#${WINDOW_ID}.gx-window .ev-items .name{font-size:14.5px}#${WINDOW_ID}.gx-window .ev-items b{font-size:17px}#${WINDOW_ID}.gx-window .ev-status{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px}#${WINDOW_ID}.gx-window .ev-status .gx-stat strong{overflow-wrap:anywhere}
       #${WINDOW_ID}.gx-window .ev-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px 14px;align-items:center}#${WINDOW_ID}.gx-window .ev-field{display:grid;gap:5px;min-width:0;color:var(--gx-dim);font-size:13px}#${WINDOW_ID}.gx-window .ev-field>*:last-child{width:100%;min-width:0}
       #${WINDOW_ID}.gx-window .ev-rows{display:grid;gap:7px}#${WINDOW_ID}.gx-window .ev-rows.ev-two{grid-template-columns:repeat(auto-fit,minmax(300px,1fr))}#${WINDOW_ID}.gx-window .ev-row{display:grid;gap:2px;padding:9px 12px;border:1px solid var(--gx-line);border-radius:8px;background:color-mix(in srgb,var(--gx-bg) 45%,var(--gx-card));font-size:14px}#${WINDOW_ID}.gx-window .ev-row span{color:var(--gx-dim);font-size:13px}
       @media(max-width:760px){#${WINDOW_ID}.gx-window .ev-status{grid-template-columns:repeat(2,minmax(0,1fr))}#${WINDOW_ID}.gx-window .gx-line-tabs{flex-wrap:wrap}}
       #${WINDOW_ID}.gx-window .th-now{display:flex;gap:11px;align-items:center;margin-bottom:10px;padding:7px 13px;border:1px solid var(--gx-line);border-left:3px solid var(--gx-lime);border-radius:9px;background:var(--gx-card);font-size:14px}#${WINDOW_ID}.gx-window .th-hero .name{font-size:17px}#${WINDOW_ID}.gx-window .ev-page>.gx-select{width:100%}
       #${WINDOW_ID}.gx-window .th-lists{display:grid;grid-template-columns:repeat(auto-fill,minmax(155px,1fr));gap:8px}#${WINDOW_ID}.gx-window .th-list{grid-template-columns:minmax(0,1fr);padding:9px 12px;cursor:pointer}#${WINDOW_ID}.gx-window .th-list b{display:block;font-size:14px}#${WINDOW_ID}.gx-window .th-list:hover{border-color:var(--gx-lime)}
       #${WINDOW_ID}.gx-window .th-chips{display:grid;grid-template-columns:repeat(auto-fill,minmax(158px,1fr));gap:8px}#${WINDOW_ID}.gx-window .th-chip{display:flex;gap:9px;align-items:center;min-height:42px;padding:5px 11px;border:1px solid var(--gx-line);border-radius:9px;background:color-mix(in srgb,var(--gx-bg) 45%,var(--gx-card));color:var(--gx-text);font-size:14px;line-height:1.2;cursor:pointer}#${WINDOW_ID}.gx-window .th-chip:hover{border-color:rgba(148,163,196,.6)}#${WINDOW_ID}.gx-window .th-chip:has(:checked){border-color:var(--gx-lime);background:color-mix(in srgb,var(--gx-lime) 13%,var(--gx-card));font-weight:600}#${WINDOW_ID}.gx-window .gx-pill .gx-pic{margin:-3px 5px -3px -3px;vertical-align:middle}
       @media(max-width:860px){#${WINDOW_ID}.gx-window .gx-two{grid-template-columns:1fr}#${WINDOW_ID}.gx-window .lp-row{grid-template-columns:20px 34px minmax(0,1fr)}#${WINDOW_ID}.gx-window .lp-row>:nth-child(n+4){grid-column:3}#${WINDOW_ID}.gx-window .lp-head{display:none}#${WINDOW_ID}.gx-window .lp-acts{flex-wrap:wrap}}
       #${WINDOW_ID}:not(.gx-window){background:var(--gx-bg)!important;color:var(--gx-text);border:1px solid rgba(148,163,196,.32)!important;border-radius:14px;box-shadow:0 24px 70px rgba(0,0,0,.62)!important;font-family:var(--gx-font)}
       #${WINDOW_ID}:not(.gx-window) .pi-head{padding:12px 16px!important;border-radius:0!important;background:none!important;border-bottom:1px solid var(--gx-line)!important}
       #${WINDOW_ID}:not(.gx-window) .pi-title{color:var(--gx-text)!important;font:700 18px/1.2 var(--gx-title)!important;letter-spacing:0;text-shadow:none}
       #${WINDOW_ID}:not(.gx-window) .pi-head>button:last-child,#${WINDOW_ID}:not(.gx-window) .pi-title-line>button:last-child{width:30px;height:30px;padding:0!important;background:transparent!important;color:var(--gx-dim)!important;border:1px solid transparent!important;border-radius:8px!important;font:20px/1 system-ui!important}
       #${WINDOW_ID}:not(.gx-window) .pi-head>button:last-child:hover{border-color:var(--gx-line)!important;color:var(--gx-text)!important}
       #${WINDOW_ID}:not(.gx-window) .pi-tb:not(.pi-head>:last-child,.pi-title-line>:last-child){border-radius:7px!important;font-family:var(--gx-font)!important;font-weight:600!important;background:rgba(148,163,196,.1);border-color:rgba(148,163,196,.34)!important;color:var(--gx-text)!important}
       #${WINDOW_ID}:not(.gx-window) .pi-tb:hover:not(:disabled){filter:brightness(1.15)}
       #${WINDOW_ID}:not(.gx-window) .pi-tb-primary{background:var(--gx-lime)!important;border-color:var(--gx-lime)!important;color:var(--gx-ink)!important}#${WINDOW_ID}:not(.gx-window) .pi-tb-danger{color:#fb8585!important;border-color:rgba(239,68,68,.5)!important}
       #${WINDOW_ID}:not(.gx-window) input:not([type=checkbox],[type=range],[type=color]),#${WINDOW_ID}:not(.gx-window) select,#${WINDOW_ID}:not(.gx-window) textarea{border:1px solid rgba(148,163,196,.3)!important;border-radius:7px!important;background:rgba(5,7,12,.45)!important;color:var(--gx-text)!important}#${WINDOW_ID}:not(.gx-window) select option{background:var(--gx-card);color:var(--gx-text)}
       #${WINDOW_ID}:not(.gx-window) input[type=checkbox]{accent-color:var(--gx-lime)!important}
       #${WINDOW_ID}:not(.gx-window) :is(.pi-form-title,.pi-headline,.m-title,.m3-title,.pi-stats-heading,.pi-hunt-menu-title){color:var(--gx-text)!important;font-weight:700}
       #${WINDOW_ID} .needs-login{opacity:.55!important;cursor:not-allowed!important}#${WINDOW_ID} button.needs-login:not(.gx-switch,.lp-act)::after{content:" \u{1F512}";font-size:.85em}
       #${WINDOW_ID} .login-hint{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 10px;padding:8px 11px;border:1px solid var(--gx-tint-edge);border-radius:8px;background:var(--gx-tint);color:var(--gx-text);font:12.5px/1.4 var(--gx-font)}#${WINDOW_ID}.gx-window .login-hint{margin:12px 18px 0}
       #${WINDOW_ID} :is(.login-hint button,.login-open){padding:6px 13px;border:0;border-radius:6px;background:var(--gx-lime);color:var(--gx-ink);font:700 12.5px var(--gx-font);cursor:pointer}#${WINDOW_ID} .login-open{margin-top:12px}
       #${WINDOW_ID} .stor-line{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:9px;padding:8px 11px;border:1px solid var(--gx-line);border-radius:8px;background:var(--gx-card);font-size:12.5px;line-height:1.4}#${WINDOW_ID} .stor-line.on{border-color:var(--gx-lime)}#${WINDOW_ID} .stor-line.bad{border-color:#b9822f}
       #${WINDOW_ID} .stor-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-bottom:8px;font-size:12.5px}#${WINDOW_ID} .stor-bar label{display:flex;align-items:center;gap:7px}#${WINDOW_ID} .stor-warn{color:#fbbf24}
       #${WINDOW_ID} .stor-sides{display:flex;flex-wrap:wrap;align-items:flex-start;gap:14px 20px;margin-top:12px}#${WINDOW_ID} .stor-left{flex:0 0 auto;padding:11px 13px 13px;border:1px solid var(--gx-line);border-radius:10px;background:var(--gx-card)}#${WINDOW_ID} .stor-right{flex:1 1 320px;min-width:0}
       #${WINDOW_ID} .stor-title{margin-bottom:8px;font:700 14px/1.3 var(--gx-font);color:var(--gx-text)}#${WINDOW_ID} .stor-title select{font:13px var(--gx-font)}#${WINDOW_ID} .stor-banks{display:flex;flex-wrap:wrap;gap:4px 20px}#${WINDOW_ID} .stor-banks .pi-bank-tab{border-top:0}
       #${WINDOW_ID} .stor-char{margin-top:10px}#${WINDOW_ID} .stor-head{display:flex;align-items:center;gap:9px;font-size:13px}#${WINDOW_ID} .stor-head b{color:var(--gx-lime)}#${WINDOW_ID} .stor-head button{margin-left:auto}
       #${WINDOW_ID} .plan-bar{display:flex;gap:8px;margin:0 0 12px}#${WINDOW_ID} .plan-bar>button{flex:1 1 0;min-width:0;display:grid;gap:1px;padding:8px 12px;border:1px solid var(--gx-line);border-radius:9px;background:var(--gx-card);color:var(--gx-text);font:13.5px/1.3 var(--gx-font);text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}#${WINDOW_ID} .plan-bar>button[aria-pressed=true]{border-color:var(--gx-lime);background:var(--gx-tint)}#${WINDOW_ID} .plan-bar>button:disabled{opacity:.5;cursor:default}#${WINDOW_ID} .plan-bar small{overflow:hidden;color:var(--gx-dim);font-size:12px;text-overflow:ellipsis;white-space:nowrap}#${WINDOW_ID} .plan-bar>.plan-edit{flex:none;align-content:center;font-weight:600}
       #${WINDOW_ID} .set-wrap{display:grid;grid-template-columns:190px minmax(0,1fr);gap:18px;align-items:start}#${WINDOW_ID} .set-nav{position:sticky;top:0;display:grid;gap:9px;padding-right:14px;border-right:1px solid var(--gx-line);min-height:300px;align-content:start}
       #${WINDOW_ID} .set-find{box-sizing:border-box;width:100%;padding:8px 10px!important;border:1px solid var(--gx-edge);border-radius:7px;background:rgba(0,0,0,.25);color:var(--gx-text);font:13px/1.3 var(--gx-font)}#${WINDOW_ID} .set-list{display:grid;gap:2px}
       #${WINDOW_ID} .set-list>button{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border:0;border-radius:7px;background:none;color:var(--gx-text);font:500 13.5px/1.3 var(--gx-font);text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
       #${WINDOW_ID} .set-list>button:hover{background:rgba(148,163,196,.09)}#${WINDOW_ID} .set-list>button.on{background:rgba(148,163,196,.17);box-shadow:inset 2px 0 var(--gx-lime);font-weight:650}#${WINDOW_ID} .set-list>button.dirty::after{content:"";width:8px;height:8px;border-radius:50%;background:#f0b94a}
       #${WINDOW_ID} .set-pane{min-width:0}#${WINDOW_ID} .set-miss{display:none!important}#${WINDOW_ID} .set-none{margin:20px 0;color:var(--gx-dim)}#${WINDOW_ID} .set-pane .sec-page+.sec-page{margin-top:16px!important}
       #${WINDOW_ID} .set-pane :is(.pi-form-title,.m3-title){margin:4px 0 9px;color:var(--gx-dim);font:600 12px/1.3 var(--gx-font);letter-spacing:.05em;text-transform:uppercase}
       #${WINDOW_ID} .set-pane :is(.pi-form-grid,.m3-grid){display:block;padding:3px 14px;border:1px solid var(--gx-line);border-radius:10px;background:var(--gx-card)}
       #${WINDOW_ID} .set-pane :is(.pi-field,.m3-field,.m3-check){display:flex!important;flex-direction:row;align-items:center;justify-content:space-between;gap:14px;min-height:42px;margin:0!important;padding:5px 0!important;border-bottom:1px solid var(--gx-line);color:var(--gx-text);cursor:pointer}#${WINDOW_ID} .set-pane .m3-check{flex-direction:row-reverse}#${WINDOW_ID} .set-pane :is(.pi-field,.m3-field,.m3-check):last-child{border-bottom:0}
       #${WINDOW_ID} .set-pane :is(.pi-field,.m3-field) :is(input[type=number],select){box-sizing:border-box;width:170px!important;padding:7px 10px!important;border:1px solid var(--gx-edge);border-radius:7px;background:rgba(0,0,0,.28);color:var(--gx-text);text-align:right}#${WINDOW_ID} .set-pane select{text-align:left}#${WINDOW_ID} .set-pane .pi-field>span:last-child:not(:first-child) input{width:110px!important}
       #${WINDOW_ID} .set-pane :is(.pi-field,.m3-check) input[type=checkbox]{flex:none;appearance:none;position:relative;width:36px!important;height:20px!important;margin:0;padding:0!important;border:0;border-radius:10px;background:rgba(148,163,196,.32);cursor:pointer}#${WINDOW_ID} .set-pane :is(.pi-field,.m3-check) input[type=checkbox]::before{content:"";position:absolute;left:3px;top:3px;width:14px;height:14px;border-radius:50%;background:#e6eaf3}#${WINDOW_ID} .set-pane :is(.pi-field,.m3-check) input[type=checkbox]:checked{background:var(--gx-lime)}#${WINDOW_ID} .set-pane :is(.pi-field,.m3-check) input[type=checkbox]:checked::before{left:19px;background:var(--gx-ink)}#${WINDOW_ID} .set-pane input:focus-visible{outline:2px solid var(--gx-lime);outline-offset:2px}
       #${WINDOW_ID} .set-note{flex:1 1 180px;color:var(--gx-dim);font:13px/1.35 var(--gx-font)}#${WINDOW_ID} .set-note:not(:empty)::before{content:"●";margin-right:8px;color:#f0b94a;font-size:11px}#${WINDOW_ID} .pi-actions [hidden]{display:none!important}#${WINDOW_ID} .pi-actions:has(.set-note){display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px;margin:0!important;padding:11px 16px!important}#${WINDOW_ID} .pi-actions:has(.set-note)>button{padding:8px 14px!important;font:600 13px/1.25 var(--gx-font)!important;text-transform:none!important;letter-spacing:0!important}#${WINDOW_ID} .pi-actions:has(.set-note)>button:last-child{background:var(--gx-lime)!important;color:var(--gx-ink)!important}
       #${WINDOW_ID} .set-json{margin-bottom:18px}#${WINDOW_ID} .set-json-head{display:flex;align-items:center;justify-content:space-between}#${WINDOW_ID} .set-views{display:flex;gap:2px;padding:2px;border-radius:8px;background:rgba(148,163,196,.13)}#${WINDOW_ID} .set-views button{padding:4px 10px;border:0;border-radius:6px;background:none;color:var(--gx-dim);font:600 12px/1.3 var(--gx-font);cursor:pointer}#${WINDOW_ID} .set-views button[aria-pressed=true]{background:rgba(148,163,196,.3);color:var(--gx-text)}
       #${WINDOW_ID} .set-table{margin-top:7px;padding:12px;border:1px solid var(--gx-line);border-radius:10px;background:var(--gx-card)}#${WINDOW_ID} .set-table[hidden],#${WINDOW_ID} .m3-area[hidden]{display:none}#${WINDOW_ID} .set-table table{width:100%;border-collapse:collapse;font:13px/1.3 var(--gx-font)}#${WINDOW_ID} .set-table :is(th,td){padding:3px 6px;border:1px solid var(--gx-line);text-align:left}#${WINDOW_ID} .set-table th{padding:7px 9px;color:var(--gx-dim);font-weight:600}#${WINDOW_ID} .set-table th:is(:nth-child(2),:nth-child(3)){width:70px}#${WINDOW_ID} .set-table th:last-child{width:32px}
       #${WINDOW_ID} .set-table td input{box-sizing:border-box;width:100%;padding:6px 5px!important;border:0;border-radius:5px;background:none;color:var(--gx-text);font:13px/1.3 ui-monospace,Consolas,monospace}#${WINDOW_ID} .set-table td input:focus{background:rgba(0,0,0,.3)}#${WINDOW_ID} .set-table .set-empty{padding:11px 9px;color:var(--gx-dim)}#${WINDOW_ID} .set-drop{border:0;background:none;color:var(--gx-dim);cursor:pointer;font-size:14px}#${WINDOW_ID} .set-drop:hover{color:#f87171}#${WINDOW_ID} .set-add{margin-top:10px;padding:7px 12px;border:1px solid var(--gx-edge);border-radius:7px;background:none;color:var(--gx-text);font:600 13px/1.25 var(--gx-font);cursor:pointer}
       @media(max-width:620px){#${WINDOW_ID} .set-wrap{grid-template-columns:1fr}#${WINDOW_ID} .set-nav{position:static;min-height:0;padding:0 0 10px;border:0;border-bottom:1px solid var(--gx-line)}#${WINDOW_ID} .set-list{display:flex;flex-wrap:wrap}}
       #${WINDOW_ID} button.pi-win{flex:none;width:30px!important;height:30px!important;margin:0!important;padding:0!important;border:1px solid transparent!important;border-radius:8px!important;background:transparent!important;color:var(--gx-dim)!important;font:16px/1 system-ui!important}#${WINDOW_ID} button.pi-win:hover{border-color:var(--gx-line)!important;color:var(--gx-text)!important}
       #${WINDOW_ID}.pi-max{left:12px!important;top:12px!important;right:auto!important;width:calc(100vw - 24px)!important;height:calc(100vh - 84px)!important;max-width:none!important;max-height:none!important;transform:none!important}#${WINDOW_ID}.pi-rolled{height:auto!important;min-height:0!important;resize:none!important}#${WINDOW_ID}.pi-rolled>:not(.pi-head){display:none!important}
       #${WINDOW_ID}:not(.gx-window):has(>.pi-head>.is-hub){display:flex;flex-direction:column}#${WINDOW_ID}:not(.gx-window):has(>.pi-head>.is-hub)>.pi-content{flex:1;height:auto;min-height:0;overflow:auto}#${WINDOW_ID}:not(.gx-window):has(>.pi-head>.is-hub)>:not(.pi-content){flex:none}
       #${WINDOW_ID}>.pi-head:has(>.is-hub){zoom:1;padding:14px 18px!important;gap:9px;flex:none}
       #${WINDOW_ID}>.pi-head:has(>.is-hub) .pi-title{text-transform:none!important;min-width:0;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
       #${WINDOW_ID} .pi-head>.is-hub{box-sizing:border-box;min-width:0}
       #${WINDOW_ID}>.pi-head:has(>.is-hub)>.m-actions,#${WINDOW_ID}>.pi-head:has(>.is-hub)>.gx-side{order:2;flex:0 0 auto;min-width:0;width:100%;max-width:100%;flex-wrap:nowrap;justify-content:flex-start;overflow-x:auto;scrollbar-width:thin}
       #${WINDOW_ID}>.pi-head:has(>.is-hub)>.gx-side:empty{display:none}
       #${WINDOW_ID}>.pi-head:has(>.is-hub)>.m-actions>*,#${WINDOW_ID}>.pi-head:has(>.is-hub)>.gx-side>*{flex:none}
       #${WINDOW_ID}:not(.pi-merchant-dashboard-window) .pi-head:has(>.is-hub){flex-wrap:wrap;row-gap:9px}#${WINDOW_ID} .pi-head:has(>.is-hub) .pi-win:last-of-type{font-size:20px!important}#${WINDOW_ID} .pi-head>.is-hub{flex:1 0 100%;max-width:100%;margin:0;overflow-x:auto;scrollbar-width:thin}#${WINDOW_ID}.pi-merchant-dashboard-window .pi-head>.is-hub{flex:none}#${WINDOW_ID} .is-hub>button{flex:none}
       #${WINDOW_ID} .sec-page[hidden]{display:none!important}#${WINDOW_ID} .sec-page{margin-top:0!important;padding-top:0!important;border-top:0!important}
       #${WINDOW_ID}:is(.pi-trio-options-window,.pi-merchant-config-window) :is(.pi-field,.m3-field,.m3-check){font:13.5px/1.35 var(--gx-font);color:var(--gx-text)}
       #${WINDOW_ID}:is(.pi-trio-options-window,.pi-merchant-config-window) :is(.pi-field input,.pi-field select,.m3-field input,.m3-field select){font:13.5px/1.3 var(--gx-font)}
       #${WINDOW_ID}:is(.pi-trio-options-window,.pi-merchant-config-window) :is(.pi-sub,.pi-muted,.m3-help){font-size:12.5px;line-height:1.45;color:var(--gx-dim)}
       #${WINDOW_ID}.pi-trio-options-window .pi-field{grid-template-columns:1fr 170px;align-items:center;margin:0;padding:7px 2px;border-bottom:1px solid var(--gx-line)}
       #${WINDOW_ID}.pi-trio-options-window .pi-field :is(select,input[type=number]){width:150px;justify-self:end}#${WINDOW_ID}.pi-trio-options-window .pi-field input[type=checkbox]{justify-self:end}#${WINDOW_ID}.pi-trio-options-window .pi-field>span:last-child:not(:first-child){justify-self:end}
       #${WINDOW_ID}.pi-trio-options-window .sec-page{min-height:290px}#${WINDOW_ID}.pi-trio-options-window .pi-actions{margin:0!important;padding:11px 16px!important}#${WINDOW_ID}.pi-merchant-config-window .m3-grid{gap:9px 16px}#${WINDOW_ID}.pi-merchant-config-window .m3-body>.m3-actions{position:sticky;bottom:-12px;z-index:2;background:var(--gx-bg)!important}
       #${WINDOW_ID}:not(.gx-window) :is(.pi-actions,.m3-actions){background:rgba(255,255,255,.025)!important;border-top:1px solid var(--gx-line)!important}
       #${WINDOW_ID} .pi-title{font-family:var(--gx-title)!important}
       html[data-caracal-live-theme="cyber"] #${WINDOW_ID}{border-color:transparent!important;border-radius:10px;background:linear-gradient(var(--gx-bg),var(--gx-bg)) padding-box,linear-gradient(135deg,#00f0ff,#7a3cff 45%,#ff2a85) border-box!important;box-shadow:0 0 24px rgba(0,240,255,.2)!important}
       html:is([data-caracal-live-theme="tavern"],[data-caracal-live-theme="crt"]) #${WINDOW_ID}{border-color:var(--clive-border)!important;border-radius:var(--clive-radius)}
`.replaceAll("#" + WINDOW_ID, "." + WINDOW_CLASS) }));
  }
  function makeDashboardWindow(title, dashboardId, layoutName = dashboardId) {
    const panelId = WINDOW_ID + "-" + Date.now().toString(36) + "-" + (++dashboardWindowSequence);
    const merchantConfig = ["merchant-config", "merchant-settings"].includes(dashboardId);
    const merchantLoot = dashboardId === "merchant-loot";
    const merchantPonty = dashboardId === "merchant-ponty";
    const merchantUpgrade = dashboardId === "merchant-upgrade";
    const merchantAnniversary = dashboardId === "merchant-anniversary";
    const merchantDeliver = dashboardId === "merchant-deliver" || dashboardId === "merchant-craft";
    const merchantDashboard = dashboardId === "merchant-dashboard";
    const merchantLog = ["merchant-log", "logs"].includes(dashboardId);
    const marketTrendWindow = dashboardId === "merchant-market-trends";
    const playerMarketWindow = dashboardId === "merchant-market";
    const trioOptions = dashboardId === "trio-options" || dashboardId === "trio-warrior-options" || dashboardId === "trio-priest-options" || dashboardId === "trio-ranger-options" || dashboardId === "trio-rogue-options" || dashboardId === "trio-mage-options";
    const trioHunt = dashboardId === "trio-hunt";
    const trioHuntMenu = dashboardId === "trio-hunt-menu";
    const trioHuntSub = dashboardId === "trio-hunt-sub";
    const trioInventory = dashboardId === "trio-inventory";
    const trioRuntime = dashboardId === "trio-runtime";
    const trioStats = dashboardId === "trio-stats";
    const trioGraphs = dashboardId === "trio-graphs";
    const trioLog = dashboardId === "trio-log";
    const gearTiers = dashboardId === "gear-tiers";
    const companionPanel = ["merchant-dashboard", "merchant-config", "merchant-settings", "merchant-loot", "merchant-ponty", "merchant-upgrade", "merchant-anniversary", "merchant-deliver", "merchant-craft", "merchant-log", "trio-options", "trio-warrior-options", "trio-priest-options", "trio-ranger-options", "trio-rogue-options", "trio-mage-options", "trio-hunt", "trio-hunt-menu", "trio-inventory", "trio-runtime", "trio-stats", "trio-graphs"].includes(dashboardId) || !!TRIO_PANELS[dashboardId];
    const controlMenu = dashboardId === "trio-ai" || trioOptions || trioHunt || trioHuntMenu || trioHuntSub;
    const native = /^trio-/.test(dashboardId || "") || ["merchant-dashboard", "merchant-stand", "merchant-server", "merchant-log", "merchant-market", "merchant-market-trends", "merchant-config", "merchant-settings", "merchant-route", "merchant-loot", "merchant-ponty", "merchant-upgrade", "merchant-anniversary", "merchant-deliver", "merchant-craft", "gear-tiers", "mail", "catalog", "bestiary", "skills", "bank", "logs"].includes(dashboardId);
    const merchant = ["merchant-dashboard", "merchant-stand", "merchant-server", "merchant-log", "merchant-market", "merchant-market-trends", "merchant-config", "merchant-settings", "merchant-route", "merchant-loot", "merchant-ponty", "merchant-upgrade", "merchant-anniversary", "merchant-deliver", "merchant-craft", "logs"].includes(dashboardId);
    const wide = ["catalog", "bestiary", "skills", "bank", "logistics", "logs", "merchant-stand", "merchant-market", "merchant-market-trends", "trio-graphs"].includes(dashboardId);
    const windowClass = (native ? (merchant ? "pi-native-window pi-merchant-window" : "pi-native-window") : "") +
      (controlMenu ? " pi-control-menu-window" : "") + (merchantDashboard ? " pi-merchant-dashboard-window" : "") +
      (merchantConfig ? " pi-merchant-config-window" : "") + (merchantLoot ? " pi-merchant-loot-window" : "") +
      (merchantPonty ? " pi-merchant-ponty-window" : "") + (merchantUpgrade ? " pi-merchant-upgrade-window" : "") +
      (merchantAnniversary ? " pi-merchant-anniversary-window" : "") + (merchantLog ? " pi-merchant-log-window" : "") +
      (trioOptions ? " pi-trio-options-window" : "") + (trioHunt ? " pi-trio-hunt-window" : "") + (trioHuntMenu ? " pi-trio-hunt-menu-window" : "") + (trioHuntSub ? " pi-trio-hunt-sub-window" : "") +
      (trioInventory ? " pi-trio-inventory-window" : "") + (trioRuntime ? " pi-trio-runtime-window" : "") +
      (trioStats ? " pi-trio-stats-window" : "") + (trioGraphs ? " pi-trio-graphs-window" : "") + (companionPanel ? " pi-companion-window" : "");
    const width = ["catalog", "skills", "drop-calculator"].includes(dashboardId) ? "min(1040px, calc(100vw - 30px))" : TRIO_PANELS[dashboardId] ? `min(${TRIO_PANELS[dashboardId][1]}px, calc(100vw - 30px))` : gearTiers ? "min(1060px, calc(100vw - 30px))" : dashboardId === "bestiary" ? "min(1040px, calc(100vw - 30px))" : trioLog ? "min(650px, calc(100vw - 30px))" : trioOptions ? "min(780px, calc(100vw - 30px))" : trioHuntSub ? "min(620px, calc(100vw - 30px))" : trioHunt ? "min(560px, calc(100vw - 30px))" : trioHuntMenu ? "min(460px, calc(100vw - 30px))" :
      trioInventory ? "max-content" : trioRuntime ? "min(610px, calc(100vw - 30px))" : trioStats ? "min(640px, calc(100vw - 30px))" : trioGraphs ? "min(1100px, calc(100vw - 30px))" :
      merchantConfig ? "min(880px, calc(100vw - 30px))" : merchantLoot ? "min(430px, calc(100vw - 30px))" :
      merchantPonty ? "min(680px, calc(100vw - 30px))" : dashboardId === "merchant-route" ? "min(640px, calc(100vw - 30px))" : merchantUpgrade ? "min(760px, calc(100vw - 30px))" :
      merchantAnniversary ? "min(740px, calc(100vw - 30px))" : merchantDeliver ? "min(680px, calc(100vw - 30px))" : merchantLog ? "min(650px, calc(100vw - 30px))" :
      marketTrendWindow ? "min(1200px, calc(100vw - 30px))" : playerMarketWindow ? "min(980px, calc(100vw - 30px))" : merchant ? "min(500px, calc(100vw - 30px))" : native ? (wide ? "min(900px, calc(100vw - 30px))" : "min(500px, calc(100vw - 30px))") : "min(900px, calc(100vw - 24px))";
    const height = gearTiers ? "min(80vh, calc(100vh - 24px))" : dashboardId === "bestiary" ? "min(84vh, calc(100vh - 60px))" : trioLog ? "min(480px, calc(100vh - 30px))" : marketTrendWindow ? "min(92vh, calc(100vh - 30px))" : playerMarketWindow ? "min(88vh, calc(100vh - 60px))" : trioOptions || trioHunt || trioHuntMenu || trioHuntSub || trioInventory || trioRuntime || trioStats || TRIO_PANELS[dashboardId] ? "auto" : trioGraphs ? "min(78vh, calc(100vh - 50px))" :
      merchantConfig ? "min(640px, calc(100vh - 110px))" : merchantAnniversary || merchantDeliver || dashboardId === "merchant-route" ? "min(82vh, calc(100vh - 110px))" :
      merchantLoot || merchantPonty || merchantUpgrade ? "min(78vh, calc(100vh - 110px))" :
      merchantLog ? "min(480px, calc(100vh - 110px))" : merchant ? "min(820px, calc(100vh - 110px))" :
      native ? "min(820px, calc(100vh - 110px))" : "min(760px, calc(100vh - 90px))";
    const panel = make("div", { id: panelId, class: WINDOW_CLASS + " " + windowClass, "data-pi-dashboard-id": dashboardId });
    Object.assign(panel.style, { position: "fixed", left: native ? "35px" : "clamp(12px, 18vw, 260px)", top: native ? "95px" : "70px", width, height,
      maxHeight: gearTiers || trioLog ? "calc(100vh - 16px)" : marketTrendWindow ? "calc(100vh - 30px)" : merchantPonty ? "calc(100vh - 30px)" : trioRuntime ? "min(70vh, calc(100vh - 40px))" : trioGraphs ? "calc(100vh - 50px)" : (trioOptions || trioHunt || trioHuntMenu || trioHuntSub || trioInventory || trioStats || TRIO_PANELS[dashboardId]) ? "min(82vh, calc(100vh - 30px))" : "",
      maxWidth: gearTiers ? "calc(100vw - 16px)" : merchantPonty || trioInventory || trioLog ? "calc(100vw - 30px)" : "", minWidth: gearTiers || trioLog ? "0" : trioOptions ? "min(360px, calc(100vw - 30px))" : trioHuntSub ? "min(620px, calc(100vw - 30px))" : trioHunt || trioHuntMenu ? "min(460px, calc(100vw - 30px))" : trioInventory ? "min(830px, calc(100vw - 30px))" : marketTrendWindow || playerMarketWindow || merchantPonty ? "min(390px, calc(100vw - 30px))" : "390px",
      minHeight: gearTiers || trioLog || trioOptions || trioHunt || trioHuntMenu || trioHuntSub || trioInventory || trioRuntime || trioStats || TRIO_PANELS[dashboardId] ? "0" : trioGraphs ? "min(360px, calc(100vh - 50px))" : merchantPonty ? "min(300px, calc(100vh - 30px))" : "320px", resize: "both", overflow: "hidden", zIndex: String(dashboardWindowZIndex) });
    if (trioOptions) { panel.style.left = "40px"; panel.style.top = "95px"; }
    if (trioHunt) { panel.style.left = "auto"; panel.style.right = "40px"; panel.style.top = "95px"; }
    if (trioHuntSub) { panel.style.left = "auto"; panel.style.right = "70px"; panel.style.top = "120px"; }
    if (trioInventory) { panel.style.left = "auto"; panel.style.right = "20px"; panel.style.top = "120px"; }
    if (trioRuntime) { panel.style.left = "auto"; panel.style.right = "25%"; panel.style.top = "20px"; }
    if (trioStats) { panel.style.left = "auto"; panel.style.right = "70px"; panel.style.top = "120px"; }
    if (marketTrendWindow || playerMarketWindow) { const width = Math.min(playerMarketWindow ? 980 : 1200, Math.max(0, window.innerWidth - 30)); panel.style.left = Math.max(15, (window.innerWidth - width) / 2) + "px"; panel.style.top = "15px"; }
    const group = window.caracalWindowTabs?.(dashboardId, panel);
    const hub = group?.classList.contains("is-hub");
    panel._layoutName = hub ? dashboardId.split("-")[0] + "-hub" : layoutName + (GX_WINDOWS[dashboardId] ? ":gx" : merchantConfig || trioOptions ? ":nav" : "");
    const saved = parseJson(window.localStorage.getItem(layoutKeyOf(panel)) || "null");
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) { panel.style.right = "auto"; panel.style.bottom = "auto"; panel.style.left = Math.max(0, Math.min(saved.left, window.innerWidth - 80)) + "px"; panel.style.top = Math.max(0, Math.min(saved.top, window.innerHeight - 60)) + "px"; }
    if (saved && Number.isFinite(saved.width)) panel.style.width = Math.min(window.innerWidth - 16, Math.max(260, saved.width)) + "px";
    if (saved && Number.isFinite(saved.height)) panel.style.height = Math.min(window.innerHeight - 16, Math.max(120, saved.height)) + "px";
    addStyle(panel);
    const header = make("div", { class: "pi-head" });
    const heading = make("div", { class: "pi-title", text: title });
    const refresh = themedButton("REFRESH", () => { if (unsavedIn(panel.dataset.piDashboardId)) { statusNode(panel, "Unsaved changes are waiting. Apply or reset them before refreshing.", true); return; } loadAndRender(panel); });
    const close = themedButton("×", () => { panel.remove(); stopRefresh(panel); });
    refresh.className += " pi-refresh-control"; refresh.title = "Refresh"; close.title = "Close";
    const headerAction = (label, titleText, handler, color = "cyan") => {
      const button = themedButton(label, handler);
      button.title = titleText;
      button.className += " pi-header-action";
      if (color === "gold") Object.assign(button.style, { background: "#3d3218", color: "#ffe093", borderColor: "#d6a844" });
      else if (color === "purple") Object.assign(button.style, { background: "#292342", color: "#d4b9ff", borderColor: "#8b6dcc" });
      else if (color === "blue") Object.assign(button.style, { background: "var(--gx-tint)", color: "var(--gx-lime)", borderColor: "var(--gx-tint-edge)" });
      return button;
    };
    if (merchantDashboard) {
      Object.assign(close.style, { background: "transparent", border: "0", color: "#999", fontSize: "20px", lineHeight: "18px", padding: "0 4px" });
      const titleLine = make("div", { class: "pi-title-line" }, heading, close);
      const actionRow = make("div", { class: "m-actions" });
      actionRow.append(merchantActionButton("CONFIG", "m-config", () => openDashboard("merchant-config")), merchantActionButton("LOG", "m-blue", () => openDashboard("merchant-log")), merchantActionButton("PONTY", "m-gold", () => sendMerchantAction(panel, "ponty")), merchantActionButton("SERVER", "m-gold", () => openDashboard("merchant-server")), merchantActionButton("COURIER", "m-green", () => sendMerchantAction(panel, "courier")), merchantActionButton("PATROL", "m-purple", () => sendMerchantAction(panel, "patrol")), merchantActionButton("BANK NOW", "m-gold", () => sendMerchantAction(panel, "bank")));
      header.append(titleLine, actionRow);
    } else if (trioInventory) {
      header.append(heading,
        headerAction("−", "Smaller inventory slots", () => { void setTrioInventoryScale(panel, -0.05); }, "gold"),
        headerAction("+", "Larger inventory slots", () => { void setTrioInventoryScale(panel, 0.05); }, "gold"),
        headerAction("SYNC ALL", "Request fresh inventories from the active Trio", () => sendTrioInventoryControl(panel, "syncAll"), "gold"), close);
    } else if (trioRuntime) {
      header.append(heading, headerAction("RESTART ALL", "Restart all active Trio characters", () => sendTrioRuntimeControl(panel, "restartAll"), "blue"), close);
    } else if (trioStats) {
      heading.textContent = "TRIO STATS";
      header.append(heading, headerAction("📈 GRAPHS", "Open Trio graphs in CaracAL+", () => openDashboard("trio-graphs")), close);
    } else {
      header.append(heading, ...(companionPanel ? [] : [refresh]), close);
    }
    panel.append(header, make("div", { class: "pi-status", "data-pi-dashboard-status": "" }), make("div", { class: "pi-content", "data-pi-dashboard-content": "" }));
    let drag = null;
    header.addEventListener("pointerdown", (event) => { focusDashboardWindow(panel); const target = event.target; if (target === refresh || target === close || (target instanceof Element && target.closest("button, input, select, textarea, a, label, [role='button']"))) return; drag = { x: event.clientX, y: event.clientY, left: panel.offsetLeft, top: panel.offsetTop }; header.setPointerCapture(event.pointerId); });
    header.addEventListener("pointermove", (event) => { if (drag) { panel.style.right = "auto"; panel.style.bottom = "auto"; panel.style.left = Math.max(0, drag.left + event.clientX - drag.x) + "px"; panel.style.top = Math.max(0, drag.top + event.clientY - drag.y) + "px"; } });
    header.addEventListener("pointerup", () => { drag = null; persistLayout(panel); });
    panel.addEventListener("mouseup", () => persistLayout(panel)); panel.addEventListener("mousedown", () => focusDashboardWindow(panel));
    document.body.append(panel);
    if (GX_WINDOWS[dashboardId]) gxDress(panel, dashboardId);
    if (group) { heading.textContent = group.title; if (group.classList.contains("is-hub")) header.append(group); else { heading.style.flex = "none"; heading.after(group); } }
    const small = make("button", { type: "button", class: "pi-tb pi-win", title: "Minimize", "aria-label": "Minimize", text: "–", "data-visitor-may": "" }), large = make("button", { type: "button", class: "pi-tb pi-win", title: "Maximize", "aria-label": "Maximize", text: "□", "data-visitor-may": "" });
    small.addEventListener("click", () => { panel.classList.remove("pi-max"); if (!window.caracalMinimize?.(panel)) panel.classList.toggle("pi-rolled"); });
    large.addEventListener("click", () => { panel.classList.remove("pi-rolled"); const on = panel.classList.toggle("pi-max"); large.textContent = on ? "❐" : "□"; large.title = on ? "Back to its size" : "Maximize"; focusDashboardWindow(panel); });
    close.classList.add("pi-win");
    close.before(small, large);
    scaleWithWidth(panel, dashboardId, hub ? `min(${hubWidth(dashboardId)}px, calc(100vw - 24px))` : GX_WINDOWS[dashboardId] ? `min(${GX_WINDOWS[dashboardId][2]}px, calc(100vw - 30px))` : width);
    if (hub) fitHub(panel, saved, hubWidth(dashboardId));
    if (hub && dashboardId.startsWith("merchant-")) window.localStorage.setItem(MERCHANT_TAB_KEY, dashboardId);
    focusDashboardWindow(panel);
    return panel;
  }
  const MERCHANT_TAB_KEY = "caracal-merchant-tab";
  /** The width all tabs of a hub are drawn for, so that no tab is zoomed more than another. */
  function hubWidth(dashboardId) { return dashboardId.startsWith("merchant-") ? 940 : 760; }
  /** Fit all tabs of a hub to a single resizable frame, including after a viewport change between visits. */
  function fitHub(panel, saved, preferredWidth) {
    const maxW = Math.max(1, window.innerWidth - 24), maxH = Math.max(1, window.innerHeight - 24);
    const width = Math.min(maxW, Math.max(360, saved?.width || preferredWidth));
    const height = Math.min(maxH, Math.max(320, saved?.height || Math.min(760, Math.round(window.innerHeight * 0.86))));
    const left = Math.min(window.innerWidth - width - 12, Math.max(12, saved?.left ?? (window.innerWidth - width) / 2));
    const top = Math.min(window.innerHeight - height - 12, Math.max(12, saved?.top ?? (window.innerHeight - height) / 2));
    Object.assign(panel.style, { boxSizing: "border-box", width: width + "px", height: height + "px",
      minWidth: "min(360px, 100vw - 24px)", minHeight: "min(320px, 100vh - 24px)",
      maxWidth: "calc(100vw - 24px)", maxHeight: "calc(100vh - 24px)",
      left: left + "px", top: top + "px", right: "auto", bottom: "auto", transform: "none", margin: "0" });
  }
  const UNSCALED_DASHBOARDS = new Set(["catalog", "logs", "script-storage", "merchant-market-trends", "trio-graphs", "trio-log", "merchant-log"]);
  /** Everything in a window shrinks with its width and grows half as fast, up to a quarter bigger, measured against the width it has by default. More height only shows more. The unscaled ones show more columns or longer lines instead. */
  function scaleWithWidth(panel, dashboardId, defaultWidth) {
    if (UNSCALED_DASHBOARDS.has(dashboardId)) return;
    const natural = defaultWidth === "max-content", set = (ratio) => panel.style.setProperty("--window-zoom", String(Math.round(Math.max(0.6, ratio > 1 ? Math.min(1.25, 1 + (ratio - 1) / 2) : ratio) * 100) / 100));
    let width = 0;
    if (!natural) {
      const probe = make("div", { style: { position: "fixed", visibility: "hidden", width: defaultWidth } });
      document.body.append(probe);
      width = probe.offsetWidth;
      probe.remove();
    }
    panel.classList.add("pi-scales");
    panel.style.minWidth = natural ? "390px" : Math.round(Math.min(width * 0.6, 620)) + "px";
    new ResizeObserver(() => {
      if (natural && panel.style.width === "max-content") return set(1);
      if (natural) {
        const chosen = panel.style.width;
        set(1);
        panel.style.width = "max-content";
        width = panel.clientWidth;
        panel.style.width = chosen;
      }
      if (panel.clientWidth) set(panel.clientWidth / width);
    }).observe(panel);
  }
  function focusDashboardWindow(panel) {
    if (!panel?.isConnected) return;
    dashboardWindowZIndex += 1;
    if (dashboardWindowZIndex >= 2147483646) {
      dashboardWindowZIndex = 2147483000;
      document.querySelectorAll("." + WINDOW_CLASS).forEach((candidate) => {
        candidate.style.zIndex = String(++dashboardWindowZIndex);
      });
    }
    panel.style.zIndex = String(dashboardWindowZIndex);
  }
  function layoutKeyOf(panel) { const id = panel.dataset.piDashboardId; return LAYOUT_KEY + ":" + (panel._layoutName || id) + (id === "merchant-market-trends" || id === "merchant-market" ? ":v3" : ""); }
  /** Where the window is and how big. A size that follows the content is left out. */
  function persistLayout(panel) {
    if (!panel?.isConnected || panel.matches(".pi-max, .pi-rolled, .caracal-minimized")) return;
    const size = window.getComputedStyle(panel);
    window.localStorage.setItem(layoutKeyOf(panel), JSON.stringify({ left: panel.offsetLeft, top: panel.offsetTop, width: panel.style.width === "max-content" ? null : parseFloat(size.width), height: panel.style.height === "auto" ? null : parseFloat(size.height) }));
  }
  function stopRefresh(panel) {
    refreshTimers.delete(panel);
    if (!refreshTimers.size && pollTimer) {
      window.clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", refreshPanels);
      pollTimer = null;
    }
  }
  async function refreshPanels() {
    if (polling || document.hidden) return;
    polling = true;
    try {
      const jobs = [];
      for (const [panel, refresh] of refreshTimers) {
        if (!panel.isConnected) { stopRefresh(panel); continue; }
        if (!panel.matches(".pi-rolled, .caracal-minimized") &&
            !unsavedIn(panel.dataset.piDashboardId) && panel.dataset.piDashboardId !== "script-storage") jobs.push([panel, refresh]);
      }
      if (!jobs.length) return;
      const snapshot = await readSnapshot();
      if (document.hidden) return;
      activeSnapshot = snapshot;
      await Promise.all(jobs.map(([panel, refresh]) => refreshTimers.get(panel) === refresh && refresh()));
    } catch {} finally { polling = false; }
  }
    function dashboardEditorActive(panel) { if (panel?.querySelector(".pi-drop-modal, .pi-catalog-modal, .mk-modal")) return true; const dashboardId = panel?.dataset?.piDashboardId || activeDashboard; if (["merchant-market", "merchant-market-trends"].includes(dashboardId) && marketViewKey() && panel._marketView === marketViewKey()) return true; if (!EDITABLE_DASHBOARDS.has(dashboardId)) return false; if (unsavedIn(dashboardId)) return true; const focused = document.activeElement; return Boolean(focused && panel.contains(focused) && ["INPUT", "SELECT", "TEXTAREA"].includes(focused.tagName)); }
  function startRefresh(panel) {
    stopRefresh(panel);
    const dashboardId = panel?.dataset?.piDashboardId || activeDashboard;
    if (STATIC_DASHBOARDS.has(dashboardId)) return;
    if (!pollTimer) {
      pollTimer = window.setInterval(refreshPanels, 3000);
      document.addEventListener("visibilitychange", refreshPanels);
    }
    refreshTimers.set(panel, async () => {
      try {
        activeDashboard = dashboardId;
        if (["merchant-dashboard", "merchant-server", "merchant-anniversary"].includes(dashboardId)) await readMerchantLiveState();
        if (dashboardId === "trio-bosses" && Date.now() - bossRadar.players > 60000) { bossRadar.players = Date.now(); await readMerchantLiveState().catch(() => {}); } if (dashboardId === "merchant-stand") { await readMerchantStandState(); await readMerchantMarketState(false, "merchant-market").catch(() => null); } if (["merchant-market", "merchant-market-trends"].includes(dashboardId)) await readMerchantMarketState(false, dashboardId);
        if (dashboardId === "skills") await readMerchantSkillsState().catch(() => {});
        if (dashboardId === "mail") await readMail();
        if (["logs", "merchant-log"].includes(dashboardId)) await readActivity();
        if (["bank", "logistics"].includes(dashboardId) && bankUnchanged(panel)) return;
        if (dashboardId === "merchant-craft" && panel._leoCraftSeen === leoCraftSignature()) return;
        if (dashboardId === "merchant-loot" && panel._lootSeen === lootSignature()) return;
        if (dashboardId === "merchant-upgrade" && (merchantLabTab !== "goals" ? panel._labSeen === labSignature() : merchantUpgradeTab === "goal" ? panel._upgradeGoalSeen === upgradeGoalSignature() : merchantUpgradeTab === "statscrolls" ? panel._statScrollSeen === statScrollSignature() : refreshUpgradeCounts(panel))) return;
        if (dashboardId === "merchant-ponty" && merchantPontyTick(panel)) return;
        if (panel.isConnected && !unsavedIn(dashboardId) && !dashboardEditorActive(panel)) {
          activeDashboard = dashboardId;
          renderActive(panel);
        }
      } catch {}
    });
  }
  function section(title, className = "pi-section") { return make("section", { class: className }, make("div", { class: "pi-section-title", text: title })); }
  function bar(labelText, value, maximum, color, display) { const percent = Math.max(0, Math.min(100, maximum ? number(value) / number(maximum, 1) * 100 : 0)); return make("div", { class: "pi-bar" }, make("div", { class: "pi-bar-fill", style: { width: percent + "%", background: color } }), make("div", { class: "pi-bar-text", text: labelText + ": " + (display ?? (formatNumber(value) + "/" + formatNumber(maximum))) })); }
  function valueFrom(object, paths, fallback = "—") { for (const path of paths) { const value = getPath(object, path); if (value !== undefined && value !== null && value !== "") return value; } return fallback; }
  function footer(panel, ...buttons) { const actions = make("div", { class: "pi-actions" }); buttons.forEach((buttonNode) => actions.append(buttonNode)); panel.appendChild(actions); return actions; }

  function merchantDuration(milliseconds) { const value = Math.max(0, number(milliseconds, 0)); if (!Number.isFinite(Number(milliseconds))) return "—"; const seconds = Math.floor(value / 1000); const days = Math.floor(seconds / 86400); const hours = Math.floor((seconds % 86400) / 3600); const minutes = Math.floor((seconds % 3600) / 60); const rest = seconds % 60; if (days) return days + "d " + hours + "h"; if (hours) return hours + "h " + minutes + "m"; if (minutes) return minutes + "m " + rest + "s"; return rest + "s"; }
  function merchantMetric(title, value, detail = "") { return make("div", { class: "m-metric" }, make("div", { class: "m-label", text: title }), make("div", { class: "m-value", text: safeText(value) }), detail ? make("div", { class: "m-detail", text: safeText(detail) }) : null); }
  const MERCHANT_ACTION_COLORS = { "m-config": ["#292342", "#d4b9ff", "#8b6dcc"], "m-blue": ["var(--gx-tint)", "var(--gx-lime)", "var(--gx-tint-edge)"], "m-gold": ["#3d3218", "#ffe093", "#d6a844"], "m-green": ["#1a2f1a", "#8eff8e", "#44bb44"], "m-purple": ["#2f2440", "#e1c7ff", "#a56dcc"] };
  function merchantActionButton(label, className, handler) {
    const button = make("button", { type: "button", class: className, text: label }); const colors = MERCHANT_ACTION_COLORS[className];
    if (colors) button.style.cssText = "background:" + colors[0] + ";color:" + colors[1] + ";border:1px solid " + colors[2] + ";border-radius:4px;padding:3px 7px;cursor:pointer;font:10px var(--gx-font);white-space:nowrap;flex:0 0 auto;text-transform:none;letter-spacing:normal;width:auto;height:auto;line-height:normal";
    button.addEventListener("click", handler); return lockIfChanging(button, label, handler);
  }
  /** Mirrors merchantDashboardHtml() in the in-game MerchantDashboard.18.js: same sections, wording and number formats. */
  function merchantInGameNumber(value) {
    const rounded = Math.round(Number(value) || 0);
    if (Math.abs(rounded) >= 1000000) return (rounded / 1000000).toFixed(1) + "M";
    if (Math.abs(rounded) >= 1000) return (rounded / 1000).toFixed(1) + "K";
    return rounded.toLocaleString();
  }
  function merchantRawValue(object, key, fallback = "—") { const value = object ? object[key] : undefined; return value === undefined || value === null || value === "" ? fallback : value; }
  function renderMerchantDashboard(content) {
    const stateEntry = entry(MERCHANT_STATE_KEY) || entrySuffix(".MerchantEvents.stateV3"); const stored = isObject(stateEntry?.value) ? stateEntry.value : {}; const state = Object.assign({}, stored, isObject(merchantLiveState) ? merchantLiveState : {}); const live = merchantLiveState && merchantLiveState.live === true; const body = make("div", { class: "m-body" });
    const percent = (value, maximum) => Math.max(0, Math.min(100, Math.round((number(maximum) ? number(value) / number(maximum) : 0) * 100)));
    const bar = (labelText, value, maximum, color) => make("div", {}, make("div", { class: "m-bar-label", text: labelText + " " + merchantRawValue(state, labelText === "HP" ? "hp" : "mp") + " / " + merchantRawValue(state, labelText === "HP" ? "max_hp" : "max_mp") }), make("div", { class: "m-bar-wrap" }, make("div", { class: "m-bar", style: { width: percent(value, maximum) + "%", background: color } })));
    const summary = make("div", { class: "m-summary" }); const identity = make("div", { class: "m-card" });
    identity.append(make("div", { class: "m-name" }, safeText(valueFrom(state, ["name", "character"], MERCHANT_NAME)) + " ", make("span", { class: "m-muted", text: "MERCHANT · LV " + safeText(valueFrom(state, ["level"], "—")) })), make("div", {}, make("span", { class: "m-live" }), safeText(valueFrom(state, ["phase"], "Waiting for merchant state"))), bar("HP", state.hp, state.max_hp, "#45bd59"), bar("MP", state.mp, state.max_mp, "#3a91df"));
    const locationCard = make("div", { class: "m-card" });
    locationCard.append(make("div", { class: "m-label", text: "Location" }), make("div", { class: "m-value", text: safeText(valueFrom(state, ["map"], "—")) }), make("div", { class: "m-detail", text: safeText(valueFrom(state, ["serverRegion", "region"], "—")) + " " + safeText(valueFrom(state, ["serverId", "id"], "—")) + " · " + safeText(valueFrom(state, ["x"], "—")) + ", " + safeText(valueFrom(state, ["y"], "—")) }), make("div", { class: "m-label", style: { marginTop: "8px" }, text: "Uptime" }), make("div", { class: "m-value", text: merchantDuration(Date.now() - number(state.sessionStartedAt, Date.now())) }));
    summary.append(identity, locationCard); body.append(summary);
    const ageSeconds = state.updatedAt ? Math.max(1, Math.floor((Date.now() - number(state.updatedAt)) / 1000)) : 0;
    body.append(make("div", { class: "m-current" }, make("div", { class: "m-current-head" }, make("strong", { text: "CURRENTLY DOING" }), make("span", { text: live ? "LIVE · " + ageSeconds + "s" : "STORED STATE" })), make("div", { class: "m-current-job", text: safeText(valueFrom(state, ["action", "phase"], "Idle")) }), make("div", { class: "m-current-step", text: safeText(valueFrom(state, ["currentStep"], "Waiting for live merchant runtime")) }), make("div", { class: "m-current-time", text: "Job: " + merchantDuration(Date.now() - number(state.actionStartedAt, Date.now())) + " · Current step: " + merchantDuration(Date.now() - number(state.stepStartedAt, Date.now())) })));
    const deferred = isObject(state.deferredCraft) ? state.deferredCraft : null;
    if (deferred) body.append(make("div", { class: "m-card", style: { marginBottom: "9px", color: "#e8bb55", fontSize: "11px", lineHeight: "1.45" } }, make("strong", { text: "Deferred crafting" }), make("br"), safeText(deferred.reason), make("br"), make("span", { class: "m-muted", text: "Recheck in " + merchantDuration(number(deferred.retryAt) - Date.now()) + ". Other merchant jobs continue." })));
    const section = (title, grid, ...metrics) => { const node = make("section", { class: "m-section" }, make("div", { class: "m-title", text: title }), make("div", { class: grid })); node.lastChild.append(...metrics); body.append(node); return node; };
    const courierPhase = state.courierPhase === "idle" || !state.courierPhase ? "Standing by" : String(state.courierPhase).replace(/_/g, " ");
    section("Courier Operation", "m-grid", merchantMetric("Status", courierPhase, "Current: " + safeText(valueFrom(state, ["courierMember"], "—"))), merchantMetric("Trips", valueFrom(state, ["sessionCourierTrips"], "—"), valueFrom(state, ["sessionDeliveries"], "—") + " deliveries"), merchantMetric("Pickups", valueFrom(state, ["sessionPickupStacks"], "—"), "Stacks collected"), merchantMetric("Junk sold", valueFrom(state, ["sessionJunkStacksSold"], "—"), "Protected loot banked"), merchantMetric("Last client", valueFrom(state, ["lastCourierService"], "None"), "Most recent service"));
    const goldDelta = Math.round(number(state.goldDelta, 0)); const goldMetric = merchantMetric("Gold", merchantInGameNumber(state.gold), (goldDelta > 0 ? "+" : "") + merchantInGameNumber(goldDelta) + " net"); goldMetric.lastChild.classList.add(goldDelta > 0 ? "m-positive" : goldDelta < 0 ? "m-negative" : "m-neutral");
    section("Inventory and Funds", "m-grid m-grid-two", goldMetric, merchantMetric("Potions", state.potions ? safeText(state.potions.hp) + " / " + safeText(state.potions.mp) : "—", "HP / MP available"));
    const gathering = isObject(state.gatheringMetrics) ? state.gatheringMetrics : {}; const gatherMetric = (skill) => { const info = isObject(gathering[skill]) ? gathering[skill] : {}; return merchantMetric(skill.charAt(0).toUpperCase() + skill.slice(1), info.status || "—", info.detail || ""); };
    section("Gathering", "m-grid m-grid-two", gatherMetric("mining"), gatherMetric("fishing"));
    const production = isObject(state.production) ? state.production : {}; const market = isObject(state.market) ? state.market : {};
    section("Automation", "m-grid m-grid-two", merchantMetric("Production", valueFrom(production, ["label", "status"], "—"), valueFrom(production, ["detail"], "")), merchantMetric("Market", valueFrom(market, ["value", "status"], "—"), valueFrom(market, ["detail"], "")));
    section("Merchant's Luck", "m-grid", merchantMetric("Trio casts", valueFrom(state, ["sessionMluckTrio"], "—"), "This session"), merchantMetric("Other players", valueFrom(state, ["sessionMluckOther"], "—"), "This session"));
    content.append(body);
  }
  const MERCHANT_LOG_CATEGORIES = [
    { key: "all", label: "All activity", color: "var(--gx-text)" },
    { key: "courier", label: "Courier", color: "var(--gx-lime)" },
    { key: "gathering", label: "Gathering", color: "#62d985" },
    { key: "mluck", label: "Mluck", color: "#62d985" },
    { key: "production", label: "Production", color: "#ba8cff" },
    { key: "market", label: "Market", color: "#f0c766" },
    { key: "banking", label: "Banking", color: "#67a7ff" },
    { key: "supplies", label: "Supplies", color: "#ff9e64" },
    { key: "safety", label: "Safety", color: "#ef6868" },
    { key: "donation", label: "Donation", color: "#ffd700" },
    { key: "system", label: "System", color: "var(--gx-dim)" },
  ];
  function merchantLogCategory(record) {
    const key = String(record?.category || record?.type || "system").toLowerCase();
    return MERCHANT_LOG_CATEGORIES.find((category) => category.key === key) || { key, label: key || "System", color: "var(--gx-dim)" };
  }
  function merchantLogTime(value) {
    const stamp = timestamp(value);
    return Number.isFinite(stamp) ? new Date(stamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—";
  }
  function merchantActivityRecords() {
    const item = entry(MERCHANT_ACTIVITY_KEY) || entrySuffix(".MerchantActivityLog.entries");
    const stored = Array.isArray(item?.value?.entries) ? item.value.entries : [];
    if (stored.length && activeDashboard !== "logs") return { entries: stored, source: item?.key || MERCHANT_ACTIVITY_KEY, label: "Shared merchant activity log" };
    const allEntries = Object.entries(activityState?.characters || {}).flatMap(([character, records]) => (Array.isArray(records) ? records : []).map((record) => ({ ...record, character })));
    if (activeDashboard === "logs" && allEntries.length) return { entries: allEntries, source: ACTIVITY_ENDPOINT, label: "Server-persisted activity history · all characters" };
    const merchantEntries = Array.isArray(activityState?.characters?.[MERCHANT_NAME]) ? activityState.characters[MERCHANT_NAME] : [];
    if (merchantEntries.length) return { entries: merchantEntries, source: ACTIVITY_ENDPOINT, label: "Server-persisted merchant activity history" };
    const fallback = Object.values(activityState?.characters || {}).flatMap((records) => Array.isArray(records) ? records : []);
    return { entries: fallback, source: ACTIVITY_ENDPOINT, label: "Server-persisted activity history" };
  }
  function renderMerchantActivity(content) {
    const data = merchantActivityRecords();
    const allEntries = data.entries.slice();
    const body = make("div", { class: "merchant-log-body" });
    const toolbar = make("div", { class: "merchant-log-toolbar" });
    const filter = make("select", {});
    MERCHANT_LOG_CATEGORIES.forEach((category) => filter.append(make("option", { value: category.key, text: category.label })));
    filter.value = MERCHANT_LOG_CATEGORIES.some((category) => category.key === merchantActivityFilter) ? merchantActivityFilter : "all";
    const search = make("input", { type: "search", placeholder: "Search activity…", value: merchantActivitySearch });
    const count = make("span", { class: "merchant-log-count" });
    const characterFilter = make("div", { class: "merchant-log-characters", role: "group", "aria-label": "Filter activity by character" });
    const knownCharacters = activeDashboard === "logs"
      ? Object.entries(activityState?.characters || {}).filter(([name, records]) => name && Array.isArray(records)).map(([name]) => name)
      : [];
    const characterNames = Array.from(new Set([...knownCharacters, ...allEntries.map((record) => String(record?.character || "").trim())].filter(Boolean)))
      .sort((left, right) => left.localeCompare(right, undefined, { sensitivity: "base" }));
    if (merchantActivityCharacter !== "all" && !characterNames.includes(merchantActivityCharacter)) merchantActivityCharacter = "all";
    const characterButtons = [["all", "All"], ...characterNames.map((name) => [name, name])].map(([key, label]) => {
      const button = make("button", { type: "button", class: "merchant-log-character", text: label });
      button.setAttribute("aria-pressed", String(merchantActivityCharacter === key));
      button.addEventListener("click", () => { merchantActivityCharacter = key; paint(); });
      characterFilter.append(button);
      return { key, button };
    });
    const list = make("div", { class: "merchant-log-list" });
    const paint = () => {
      merchantActivityFilter = filter.value;
      merchantActivitySearch = search.value;
      characterButtons.forEach(({ key, button }) => {
        const selected = merchantActivityCharacter === key;
        button.classList.toggle("active", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
      const needle = merchantActivitySearch.trim().toLowerCase();
      const visible = allEntries.filter((record) => {
        const category = merchantLogCategory(record);
        if (merchantActivityCharacter !== "all" && record?.character !== merchantActivityCharacter) return false;
        if (merchantActivityFilter !== "all" && category.key !== merchantActivityFilter) return false;
        if (!needle) return true;
         return [record?.character, record?.message, record?.text, record?.category, record?.type, record?.level, category.label].filter(Boolean).join(" ").toLowerCase().includes(needle);
      }).slice().reverse();
      count.textContent = visible.length + " of " + allEntries.length + " entries";
      list.replaceChildren();
      if (!visible.length) {
        list.append(make("div", { class: "merchant-log-empty", text: allEntries.length ? "No activity matches the current filter." : "No merchant activity has been published yet." }));
        return;
      }
      visible.forEach((record) => {
        const category = merchantLogCategory(record);
        const badge = make("span", { class: "merchant-log-category", text: category.label });
        badge.style.color = category.color;
        badge.style.borderColor = category.color;
         list.append(make("div", { class: "merchant-log-row" }, make("span", { class: "merchant-log-time", text: merchantLogTime(record?.at || record?.time || record?.updatedAt) }), badge, make("span", { class: "merchant-log-message", text: safeText((record?.character ? record.character + ": " : "") + (record?.message || record?.text || JSON.stringify(record))) })));
      });
    };
    filter.addEventListener("change", paint);
    search.addEventListener("input", paint);
    toolbar.append(filter, search, count);
    body.append(toolbar, characterFilter, list, sourceNote(data.source, data.label));
    content.append(body);
    paint();
  }
  function renderMerchantLog(content) { renderMerchantActivity(content); }
  /** The choice of server with its SWITCH button. It moves the whole team. */
  function merchantServerRow(panel, state, servers) {
    const row = make("div", { class: "m-server-row" }); const select = make("select", {}); servers.forEach((server) => { const value = safeText(server.region) + "|" + safeText(server.id); const label = safeText(server.region) + " " + safeText(server.id) + (server.players == null ? "" : " · " + server.players + " players"); select.append(make("option", { value, text: label })); });
    const current = state.currentServer ? safeText(state.currentServer.region) + "|" + safeText(state.currentServer.id) : ""; if (current && servers.some((server) => safeText(server.region) + "|" + safeText(server.id) === current)) select.value = current; row.append(select, themedButton("SWITCH", async () => { const parts = String(select.value || "").split("|"); if (parts.length !== 2 || !parts[0] || !parts[1]) return statusNode(panel, "No server is available from the live merchant runtime.", true); await sendMerchantAction(panel, "server", { region: parts[0], id: parts[1] }); }, "primary")); return row;
  }
  /** The server switch for the ping window. */
  async function serverSwitch() {
    const state = await readMerchantLiveState(), box = make("div"), servers = Array.isArray(state?.servers) ? state.servers : [];
    box.append(merchantServerRow(box, state || {}, servers), make("div", { "data-pi-dashboard-status": "", style: { display: "none", marginTop: "6px", font: "12px system-ui,sans-serif" } }));
    return box;
  }
  function renderMerchantServer(content, panel) {
    const state = isObject(merchantLiveState) ? merchantLiveState : {}; const body = make("div", { class: "m-body" }); const servers = Array.isArray(state.servers) ? state.servers : []; body.append(make("div", { class: "m-title", text: "Merchant Server" }), make("div", { class: "m-muted", text: "This uses the same coordinated server-switch request as the in-game SERVER panel." }));
    const row = merchantServerRow(panel, state, servers); body.append(row); if (!servers.length) body.append(make("div", { class: "m-muted", text: "The server list is unavailable until the merchant runtime is connected." })); body.append(sourceNote(MERCHANT_LIVE_ENDPOINT, "Live CaracAL merchant runtime")); content.append(body);
  }
  function listingText(item) {
    const quantity = Number(item?.quantity);
    const price = item?.giveaway ? "GIVEAWAY" : (item?.price === null || item?.price === undefined ? "Price unavailable" : formatNumber(item.price) + " gold");
    return (item?.side || "SELL") + " · " + (Number.isFinite(quantity) && quantity > 1 ? "×" + formatNumber(quantity) + " · " : "") + price;
  }
  function renderListingCard(item, owner, detail) {
    const catalogItem = gameCatalogItem(item?.name);
    const icon = gameIcon(catalogItem?.skin || item?.skin || item?.name, "m-listing-icon", item);
    const name = safeText(item?.name || "Unknown item") + (Number(item?.level) > 0 ? " +" + formatNumber(item.level) : "");
    return make("article", { class: "m-listing" }, icon, make("div", { style: { minWidth: "0" } }, make("div", { class: "m-listing-name", text: name, title: name }), make("div", { class: "m-listing-meta", text: listingText(item) }), make("div", { class: "m-listing-detail", text: [owner, detail, item?.slot].filter(Boolean).join(" · ") })));
  }
  const STAND_REQUEST_KEY = MERCHANT_NAME + ".MerchantStand.request";
  const standUi = { mode: "sell", want: null, wantLevel: 0, wantQ: 1, wantSearch: "", buy: "", buyLevel: 0, minutes: 60, tab: "stand", source: "all", search: "", pick: "", q: 1, price: "", prices: new Map() };
  const standProperty = (item) => item?.p || item?.metadata?.p || "";
  const standKey = (item) => [item.name, Number(item.level) || 0, standProperty(item)].join("|");

  /** What the storage characters hold, unless the Merchant may not ask for it. */
  function storedItems() {
    const record = storageRecord();
    return record && record.auto !== false ? record.characters.flatMap((character) => character.items) : [];
  }
  const standWhere = (row) => [row.bag ? "Bag " + formatNumber(row.bag) : "", row.bank ? "Bank " + formatNumber(row.bank) : "", row.stored ? "Storage characters " + formatNumber(row.stored) : ""].filter(Boolean).join(" \u00b7 ");
  /** What the Merchant carries and what the bank holds, one line for each kind and level. Locked pieces cannot be sold. */
  function standStock() {
    const found = new Map(), add = (place) => (item) => {
      if (!item?.name || item.l || item.b || item.locked || item.bound || item.name === "placeholder" || gameCatalogItem(item.name)?.definition?.stand) return;
      const key = standKey(item), known = found.get(key) || { key, name: item.name, level: Number(item.level) || 0, p: standProperty(item), bag: 0, bank: 0, stored: 0 };
      known[place] += Number(item.q ?? item.quantity) || 1;
      found.set(key, known);
    };
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value, saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || {};
    if (Array.isArray(bank?.tabs)) bank.tabs.forEach((tab) => bankTabSlots(tab).forEach(add("bank")));
    else Object.keys(saved).filter((key) => /^items\d+$/.test(key) && Array.isArray(saved[key])).forEach((key) => saved[key].forEach(add("bank")));
    (characterStateFor(MERCHANT_NAME)?.inventory?.slots || []).forEach(add("bag"));
    storedItems().forEach(add("stored"));
    return found;
  }

  /** Three leading digits, rounded down. */
  function standRound(price) {
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, price))) - 2);
    return Math.max(1, Math.floor(price / unit) * unit);
  }

  /** Prices to choose from, the suggested one first. Sellers and buyers on all servers come from the game's list and ALData, the usual price from what was seen in seven days. */
  function standPrices(item) {
    const group = (isObject(merchantMarketState) ? marketGroups(merchantMarketState) : new Map()).get(standKey(item)), vendor = marketVendor(item), asks = group?.asks || [], bids = group?.bids || [];
    const usual = marketUsual(standKey(item), "SELL", Date.now() - 7 * 864e5).price, floor = Math.max(vendor * 1.05, bids[0]?.price || 0), options = [];
    const add = (label, price, note) => { if (price > 0 && !options.some((option) => option.price === price)) options.push({ label, price, note }); };
    const above = (price) => { const rounded = standRound(price); return rounded >= floor ? rounded : Math.ceil(floor); };
    const dumped = asks[0] && usual && asks[0].price < usual * 0.6 && asks[0].quantity <= 2;
    if (asks[0] && !dumped) add("Suggested", above(asks[0].price * 0.99), `just below the cheapest of ${asks.length} seller${asks.length === 1 ? "" : "s"} (${asks[0].seller}, ${asks[0].server})`);
    else if (usual) add("Suggested", above(usual), dumped ? `the usual price; ${asks[0].seller} sells ${asks[0].quantity} far below it` : "the usual price of the last seven days, nobody sells it right now");
    else if (bids[0]) add("Suggested", standRound(bids[0].price * 1.15), "a little above the best buyer, nobody sells it right now");
    else add("Suggested", standRound(Math.max(1, vendor) * 2), "twice what a vendor pays; no other price is known");
    if (usual) add("Usual", standRound(usual), "what it cost for most of the last seven days");
    if (asks.length > 2) add("Middle", standRound(asks[Math.floor(asks.length / 2)].price), "half of the sellers ask more");
    if (bids[0]) add("Best buyer", bids[0].price, `${bids[0].seller} on ${bids[0].server} pays this now`);
    add("Never sells", standRound(Math.max(1000000, vendor * 1000)), "only there so that the stand always has a listing for Merrit");
    return { options, group, vendor };
  }

  /** Prices for a buy order, the suggested one first: just above the other buyers, below what a seller asks. */
  function standBuyPrices(item) {
    const { group, vendor } = standPrices(item), asks = group?.asks || [], bids = group?.bids || [], usual = marketUsual(standKey(item), "SELL", Date.now() - 7 * 864e5).price, options = [];
    const add = (label, price, note) => { if (price > 0 && !options.some((option) => option.price === price)) options.push({ label, price: Math.max(1, Math.ceil(price)), note }); };
    if (bids[0] && !(asks[0]?.price <= bids[0].price * 1.02)) add("Suggested", bids[0].price * 1.02, `just above the best of ${bids.length} buyer${bids.length === 1 ? "" : "s"} (${bids[0].seller}, ${bids[0].server})`);
    else if (asks[0] || usual) add("Suggested", standRound(Math.min(asks[0]?.price || Infinity, usual || Infinity) * 0.85), "15% below what it costs, nobody else asks for it");
    else add("Suggested", standRound(Math.max(1, vendor) * 1.5), "more than a vendor pays; no other price is known");
    if (usual) add("Usual", standRound(usual), "what it cost for most of the last seven days");
    if (asks[0]) add("Cheapest seller", asks[0].price, `${asks[0].seller} on ${asks[0].server} sells it for this now, so you can also buy it there`);
    return { options, group, vendor };
  }

  const standLevels = (name) => { const item = gameCatalogItem(name)?.definition || {}; return Boolean(item.upgrade || item.compound); };
  const standStacks = (name) => Boolean(gameCatalogItem(name)?.definition?.s);
  /** What one order or listing says, for example "for Staff +8 or higher". */
  const standWantText = (want) => `for ${Number(want.q) > 1 ? formatNumber(want.q) + " × " : ""}${marketLabel(want)}${standLevels(want.name) ? Number(want.level) > 0 ? " or higher" : " of any level" : ""}`;
  function standJobText(job) {
    if (job.op === "buy") return "buying for " + formatNumber(job.price) + " each";
    if (job.op === "offer") return standWantText(job.want);
    if (job.op === "buyfrom") return "buying for " + formatNumber(job.price * job.q) + " gold from " + job.seller + " on " + job.region + " " + job.server;
    if (job.op === "sellto") return `for ${formatNumber(job.price)} each to ${job.buyer} on ${job.region} ${job.server}`;
    if (job.op === "gift") return `giveaway for ${job.minutes} minutes`;
    return formatNumber(job.price) + " each";
  }

  /** All items of the game to choose from: what players trade right now first, then the valuable ones. */
  function standCatalog(search, pick, chosen) {
    const box = make("div", { style: { display: "grid", gap: "8px" } }), list = make("div", { class: "lp-list" }), traded = new Set(), input = make("input", { type: "search", class: "gx-input", placeholder: "🔍  Search all items of the game...", value: search });
    (isObject(merchantMarketState) ? marketGroups(merchantMarketState) : new Map()).forEach((group) => traded.add(group.name));
    const items = (Array.isArray(trioGameData.items) ? trioGameData.items : []).filter((item) => item?.id && item.id !== "placeholder"), fill = () => {
      const wanted = input.value.trim().toLowerCase(), found = items.filter((item) => !wanted || (item.name + " " + item.id).toLowerCase().includes(wanted));
      found.sort((a, b) => traded.has(b.id) - traded.has(a.id) || number(b.value) - number(a.value));
      list.replaceChildren(...found.slice(0, 80).map((item) => { const line = make("button", { type: "button", class: "gx-item st-pick" + (item.id === chosen ? " pick" : "") }, gxPicture(item.id, 32), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: marketLabel({ name: item.id }) }), make("small", { text: traded.has(item.id) ? "Traded by players right now" : safeText(item.definition?.type || "") })), make("span", { class: "t-gold", text: marketGold(marketVendor({ name: item.id })), title: "What a vendor pays" })); line.addEventListener("click", () => pick(item.id)); return line; }));
      if (!found.length) list.append(make("div", { class: "gx-label", text: "Nothing matches." }));
      if (found.length > 80) list.append(make("div", { class: "gx-label", text: `${found.length - 80} more. Search for them.` }));
    };
    input.addEventListener("input", () => { standUi.wantSearch = input.value; fill(); });
    fill();
    box.append(input, list);
    return box;
  }
  const standField = (label, value, change, { min = 1, max = "", width = 100 } = {}) => {
    const input = make("input", { class: "gx-input", type: "number", min: String(min), max: String(max), step: "1", value, style: { width: width + "px" } });
    input.addEventListener("input", () => change(input.value));
    return make("label", { class: "gx-line" }, make("span", { class: "gx-label", text: label }), input);
  };
  const standChips = (options, now, use) => options.map((entry) => { const chip = make("button", { type: "button", class: "gx-pill" + (entry.price === now ? " lime" : ""), title: entry.note, text: entry.label + " " + marketGold(entry.price) }); chip.addEventListener("click", () => use(entry.price)); return chip; });
  const standOffers = (group) => { const cards = ["asks", "bids"].map((side) => group?.[side].length && make("div", { class: "gx-card st-offers" }, make("div", { class: "gx-h", text: side === "asks" ? "Sellers" : "Buyers" }), ...group[side].slice(0, 5).map((offer) => make("div", { class: "gx-line" }, make("b", { class: "t-gold", text: marketGold(offer.price), title: formatNumber(offer.price) }), make("span", { class: "t-dim", text: "× " + formatNumber(offer.quantity) }), make("span", { text: offer.seller }), make("span", { class: "t-dim", text: offer.server }))))).filter(Boolean); return cards.length ? make("div", { class: "st-two" }, ...cards) : null; };

  /** Orders to buy something: any item of the game, its level, how many and for how much. */
  function standBuyForm(top, main, panel) {
    const name = standUi.buy;
    if (name) {
      const item = { name, level: standLevels(name) ? number(standUi.buyLevel) : 0, p: "" }, { options, group, vendor } = standBuyPrices(item), gold = number(characterStateFor(MERCHANT_NAME)?.gold), saved = number((entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value?.gold);
      if (!(Number(standUi.price) >= 1)) standUi.price = String(options[0].price);
      const price = make("input", { class: "gx-input", type: "number", min: "1", step: "1", value: standUi.price, style: { width: "150px" } }), total = make("span", { class: "t-gold" }), hint = make("div", { class: "gx-label" }), chips = make("div", { class: "gx-line" });
      const put = gxButton("Put the order up", () => { const job = { op: "buy", name, level: item.level, p: "", q: Math.max(1, Math.floor(number(standUi.q, 1))), price: Math.floor(Number(price.value)) }; Object.assign(standUi, { buy: "", price: "" }); void standSend(panel, job); }, "go");
      const show = () => {
        standUi.price = price.value;
        const each = Math.floor(Number(price.value)), count = Math.floor(number(standUi.q)), sum = each * count, option = options.find((entry) => entry.price === each);
        total.textContent = each >= 1 && count >= 1 ? marketGold(sum) + " in all" : "";
        put.disabled = !(each >= 1 && each <= 99999999999 && count >= 1 && count <= (standStacks(name) ? 9999 : 99));
        hint.textContent = (option ? option.note[0].toUpperCase() + option.note.slice(1) + ". " : each < vendor ? "A vendor pays more: " + formatNumber(Math.round(vendor)) + ". " : "Your own price. ") + (saved + gold > 0 && sum > gold + saved ? "You do not have that much gold." : "He takes the gold along from the bank and keeps it on him while the order is up. What he buys goes into the bank.");
        chips.replaceChildren(...standChips(options, each, (value) => { price.value = String(value); show(); }));
      };
      price.addEventListener("input", show); show();
      main.append(make("div", { class: "gx-card st-order" }, gxLine(gxPicture(name, 44, { box: true }), make("div", { class: "name", text: "Buy " + marketLabel(item), style: { fontWeight: "700", fontSize: "16px", flex: "1" } }), gxButton("×", () => { Object.assign(standUi, { buy: "", price: "" }); renderActive(panel); }, "small link")),
        gxLine(standLevels(name) ? standField("Exactly level", standUi.buyLevel, (value) => { standUi.buyLevel = Math.min(12, Math.max(0, Math.floor(number(value)))); standUi.price = ""; }, { min: 0, max: 12, width: 70 }) : null, standLevels(name) ? gxButton("Show prices", () => renderActive(panel), "small") : null, standField("Amount", standUi.q, (value) => { standUi.q = value; show(); }), make("label", { class: "gx-line" }, make("span", { class: "gx-label", text: "Price each" }), price), total, make("span", { class: "gx-grow" }), put), chips, hint, standOffers(group)));
    }
    main.append(standCatalog(standUi.wantSearch, (id) => { Object.assign(standUi, { buy: id, buyLevel: 0, q: 1, price: "" }); renderActive(panel); const scroll = panel.querySelector(".gx-main"); if (scroll) scroll.scrollTop = 0; }, name));
  }

  /** The order for one of his own items that is not for gold: item for item, or a giveaway. */
  function standSpecialForm(main, panel, chosen) {
    const most = chosen.bag + chosen.bank + chosen.stored, gift = standUi.mode === "gift", want = standUi.want, amount = standField(gift ? "Amount" : "You give", standUi.q, (value) => { standUi.q = value; check(); }, { max: most });
    const put = gxButton(gift ? "Give it away" : "Put the trade up", () => {
      const job = { op: gift ? "gift" : "offer", name: chosen.name, level: chosen.level, p: chosen.p, q: Math.floor(Number(standUi.q)) };
      if (gift) job.minutes = Math.min(600, Math.max(5, Math.floor(number(standUi.minutes, 60))));
      else job.want = { name: want, ...(standLevels(want) && standUi.wantLevel > 0 ? { level: standUi.wantLevel } : {}), ...(standStacks(want) ? { q: Math.max(1, Math.floor(number(standUi.wantQ, 1))) } : {}) };
      Object.assign(standUi, { pick: "", want: null });
      void standSend(panel, job);
    }, "go"), hint = make("div", { class: "gx-label" });
    const check = () => {
      const count = Math.floor(Number(standUi.q)), valid = count >= 1 && count <= most;
      put.disabled = !valid || !gift && !want;
      if (gift) { hint.textContent = "Players at the stand can join. When the time is up the game picks a winner. A giveaway cannot be taken back."; return; }
      if (!want) { hint.textContent = "Choose below what you want for it."; return; }
      const mine = standPrices(chosen).options[0].price * count, theirs = standPrices({ name: want, level: standLevels(want) ? standUi.wantLevel : 0, p: "" }).options[0].price * (standStacks(want) ? number(standUi.wantQ, 1) : 1);
      hint.textContent = `You give about ${marketGold(mine)}, you get about ${marketGold(theirs)}. The whole lot goes to the first player who brings it. What he gets goes into the bank.`;
    };
    main.append(make("div", { class: "gx-card st-order" }, gxLine(gxPicture(chosen.name, 44, { box: true }), make("div", { style: { flex: "1", minWidth: "120px" } }, make("div", { class: "name", text: marketLabel(chosen), style: { fontWeight: "700", fontSize: "16px" } }), make("small", { class: "t-dim", text: `Bag ${formatNumber(chosen.bag)} · Bank ${formatNumber(chosen.bank)}` })),
      gift || !want ? null : gxLine(make("b", { text: "⇄" }), gxPicture(want, 44, { box: true }), make("div", { class: "name", text: marketLabel({ name: want }), style: { fontWeight: "700", fontSize: "16px" } })), gxButton("×", () => { Object.assign(standUi, { pick: "", want: null }); renderActive(panel); }, "small link")),
      gxLine(amount, gift ? standField("Minutes", standUi.minutes, (value) => { standUi.minutes = value; }, { min: 5, max: 600 }) : null,
        !gift && want && standLevels(want) ? standField("Lowest level", standUi.wantLevel, (value) => { standUi.wantLevel = Math.min(12, Math.max(0, Math.floor(number(value)))); check(); }, { min: 0, max: 12, width: 70 }) : null,
        !gift && want && standStacks(want) ? standField("You get", standUi.wantQ, (value) => { standUi.wantQ = value; check(); }, { max: 9999 }) : null, make("span", { class: "gx-grow" }), !gift && want ? gxButton("Other item", () => { standUi.want = null; renderActive(panel); }, "small") : null, put), hint));
    check();
    if (!gift && !want) main.append(make("div", { class: "gx-h", text: "What do you want for it?" }), standCatalog(standUi.wantSearch, (id) => { Object.assign(standUi, { want: id, wantLevel: 0, wantQ: 1 }); renderActive(panel); const scroll = panel.querySelector(".gx-main"); if (scroll) scroll.scrollTop = 0; }));
  }

  /** Orders the Merchant has not worked off yet, and his answers to the last ones. */
  function standOrders() {
    const jobs = entry(STAND_REQUEST_KEY)?.value?.jobs, done = entry(MERCHANT_NAME + ".MerchantStand.status")?.value?.done || {};
    return { open: (Array.isArray(jobs) ? jobs : []).filter((job) => !done[job.id] && Date.now() - job.at < 864e5), done: Object.entries(done).map(([id, answer]) => ({ ...answer, id })).sort((a, b) => b.at - a.at) };
  }

  async function standSend(panel, job) {
    try {
      activeSnapshot = await readSnapshot();
      const jobs = standOrders().open.filter((other) => !(other.slot && other.slot === job.slot));
      if (job.op === "buyfrom" && jobs.some(other => marketPurchaseConflict(other, job))) {
        statusNode(panel, "This purchase is already queued.");
        return;
      }
      await writeEntries({ [STAND_REQUEST_KEY]: { jobs: [...jobs, { id: "stand:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), at: Date.now(), ...job }], updatedAt: Date.now() } }, { [STAND_REQUEST_KEY]: activeSnapshot.entries[STAND_REQUEST_KEY] ?? null });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      statusNode(panel, "Sent to the Merchant. He does it when his current job is finished.");
    } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
  }

  async function standCancel(panel, id) {
    try {
      activeSnapshot = await readSnapshot();
      await writeEntries({ [STAND_REQUEST_KEY]: { jobs: standOrders().open.filter((job) => job.id !== id), updatedAt: Date.now() } }, { [STAND_REQUEST_KEY]: activeSnapshot.entries[STAND_REQUEST_KEY] ?? null });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
    } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
  }

  function standListings(main, panel, items, open) {
    const waiting = new Map(open.filter((job) => job.slot).map((job) => [job.slot, job]));
    items.forEach((item) => {
      const slot = /^trade/.test(String(item.slot)) ? String(item.slot) : "trade" + item.slot, own = { name: item.name, level: Number(item.level) || 0, p: item.side === "BUY" ? "" : item.p || item.property || "" }, amount = Number(item.quantity ?? item.q) || 1, price = Number(item.price) || 0, buying = item.side === "BUY";
      const { group, vendor } = standPrices(own), cheapest = group?.asks[0], job = waiting.get(slot), label = marketLabel(own);
      const input = make("input", { class: "gx-input small", type: "number", min: "1", step: "1", value: standUi.prices.get(slot) ?? price, style: { width: "118px" }, "aria-label": "Price of " + label }), save = gxButton("Change", () => { standUi.prices.delete(slot); void standSend(panel, { op: "price", slot, ...own, price: Math.floor(Number(input.value)) }); }, "small");
      const check = () => { save.disabled = !(Number(input.value) >= 1) || Math.floor(Number(input.value)) === price; };
      input.addEventListener("input", () => { standUi.prices.set(slot, input.value); check(); });
      check();
      const plain = !item.want && !item.giveaway, bid = buying && group?.bids.find((offer) => offer.seller !== MERCHANT_NAME);
      const note = buying ? bid?.price > price ? `${bid.seller} (${bid.server}) pays ${marketGold(bid.price)}` : "You pay the most of all buyers" : cheapest ? cheapest.price < price ? `${cheapest.seller} (${cheapest.server}) asks ${marketGold(cheapest.price)}` : "Cheapest on all servers" : vendor > price ? "A vendor pays more: " + marketGold(vendor) : "Nobody else sells it right now";
      main.append(make("div", { class: "gx-item st-item" + (job ? " now" : "") }, gxPicture(item.name, 38), make("div", { style: { minWidth: "0" } }, make("div", { class: "name" }, buying ? make("span", { class: "gx-pill lime", text: "Buying", style: { marginRight: "6px" } }) : null, label, amount > 1 ? make("span", { class: "t-dim", text: " × " + formatNumber(amount) }) : null),
        item.want ? make("small", { class: "gx-line", style: { gap: "5px" } }, "⇄", gxPicture(item.want.name, 22), standWantText(item.want)) : item.giveaway ? make("small", { text: `Giveaway, ${item.giveaway} min left, ${item.joined || 0} joined` }) : make("small", {}, make("b", { class: "t-gold", text: formatNumber(price) }), ` each${amount > 1 ? " · " + marketGold(price * amount) + " in all" : ""} · ${note}`)),
        item.fresh ? gxPill("Just listed", "green") : job ? gxLine(gxPill(job.op === "remove" ? "Coming off" : "New price " + marketGold(job.price), "gold"), gxButton("Undo", () => void standCancel(panel, job.id), "small link")) : gxLine(plain ? input : null, plain ? save : null, item.giveaway ? null : gxButton("Take off", () => void standSend(panel, { op: "remove", slot, ...own }), "small"))));
    });
    if (!items.length) main.append(make("div", { class: "gx-card gx-label", text: "Nothing is on the stand. Choose something under Add items." }));
    main.append(make("div", { class: "gx-label", text: "What you put on the stand stays there until it is sold or you take it off, here or in the game. A piece that comes off stays in his bag; stacks follow the loot rules again." }));
  }

  const STAND_MODES = [["sell", "Sell for gold"], ["buy", "Buy"], ["trade", "Trade for an item"], ["gift", "Give away"]];
  function standAdd(top, main, panel) {
    top.append(gxTabs(STAND_MODES, standUi.mode, (mode) => { Object.assign(standUi, { mode, pick: "", want: null, buy: "", price: "", q: 1, wantSearch: "" }); renderActive(panel); }, true));
    if (standUi.mode === "buy") return standBuyForm(top, main, panel);
    const stock = standStock(), rows = [...stock.values()].filter((row) => standUi.source === "all" || row[standUi.source] > 0), list = make("div", { class: "lp-list" });
    const search = make("input", { type: "search", class: "gx-input", placeholder: "🔍  Search his items...", value: standUi.search, style: { flex: "1", minWidth: "180px" } });
    const chosen = stock.get(standUi.pick);
    const choose = (row) => { standUi.pick = row.key; standUi.q = standUi.mode === "sell" ? row.bag || row.bank || row.stored : 1; standUi.price = String(standPrices(row).options[0].price); renderActive(panel); const scroll = panel.querySelector(".gx-main"); if (scroll) scroll.scrollTop = 0; };
    const fill = () => {
      const wanted = standUi.search.trim().toLowerCase(), shown = rows.filter((row) => !wanted || (marketLabel(row) + " " + row.name).toLowerCase().includes(wanted)).map((row) => ({ ...row, worth: standPrices(row).options[0].price })).sort((a, b) => b.worth * (b.bag + b.bank) - a.worth * (a.bag + a.bank));
      list.replaceChildren(...shown.slice(0, 200).map((row) => { const line = make("button", { type: "button", class: "gx-item st-pick" + (row.key === standUi.pick ? " pick" : "") }, gxPicture(row.name, 32), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: marketLabel(row) }), make("small", { text: standWhere(row) })), make("span", { class: "t-gold", text: marketGold(row.worth), title: "Suggested price for one" })); line.addEventListener("click", () => choose(row)); return line; }));
      if (!shown.length) list.append(make("div", { class: "gx-label", text: "Nothing matches." }));
      if (shown.length > 200) list.append(make("div", { class: "gx-label", text: `The ${shown.length - 200} least valuable are not shown. Search for them.` }));
    };
    search.addEventListener("input", () => { standUi.search = search.value; fill(); });
    if (!chosen || standUi.mode !== "trade" || standUi.want) top.append(gxLine(search, gxTabs([["all", "All"], ["bag", "Bag"], ["bank", "Bank"], ...(storedItems().length ? [["stored", "Storage"]] : [])], standUi.source, (source) => { standUi.source = source; renderActive(panel); }, true)));
    if (chosen && standUi.mode !== "sell") {
      standSpecialForm(main, panel, chosen);
      if (standUi.mode === "trade" && !standUi.want) return;
    } else if (chosen) {
      const { options, group, vendor } = standPrices(chosen), most = chosen.bag + chosen.bank + chosen.stored, price = make("input", { class: "gx-input", type: "number", min: "1", step: "1", value: standUi.price, style: { width: "150px" } }), amount = make("input", { class: "gx-input", type: "number", min: "1", max: String(most), step: "1", value: standUi.q, style: { width: "100px" } });
      const total = make("span", { class: "t-gold" }), hint = make("div", { class: "gx-label" }), chips = make("div", { class: "gx-line" }), put = gxButton("Put on the stand", () => { const job = { op: "list", name: chosen.name, level: chosen.level, p: chosen.p, q: Math.min(most, Math.max(1, Math.floor(Number(amount.value)))), price: Math.floor(Number(price.value)) }; standUi.pick = ""; void standSend(panel, job); }, "go");
      const show = () => {
        standUi.price = price.value; standUi.q = amount.value;
        const each = Math.floor(Number(price.value)), count = Math.floor(Number(amount.value)), option = options.find((entry) => entry.price === each);
        total.textContent = each >= 1 && count >= 1 ? marketGold(each * count) + " in all" : "";
        hint.textContent = option ? option.note[0].toUpperCase() + option.note.slice(1) + "." : each < vendor ? "A vendor pays more: " + formatNumber(Math.round(vendor)) + "." : "Your own price.";
        put.disabled = !(each >= 1 && count >= 1 && count <= most);
        chips.replaceChildren(...standChips(options, each, (value) => { price.value = String(value); show(); }));
      };
      price.addEventListener("input", show); amount.addEventListener("input", show); show();
      main.append(make("div", { class: "gx-card st-order" }, gxLine(gxPicture(chosen.name, 44, { box: true }), make("div", { style: { flex: "1", minWidth: "120px" } }, make("div", { class: "name", text: marketLabel(chosen), style: { fontWeight: "700", fontSize: "16px" } }), make("small", { class: "t-dim", text: `${standWhere(chosen)} · vendor pays ${formatNumber(Math.round(vendor))}` })), gxButton("×", () => { standUi.pick = ""; renderActive(panel); }, "small link")),
        gxLine(make("label", { class: "gx-line" }, make("span", { class: "gx-label", text: "Amount" }), amount), make("label", { class: "gx-line" }, make("span", { class: "gx-label", text: "Price each" }), price), total, make("span", { class: "gx-grow" }), put), chips, hint, standOffers(group)));
    }
    main.append(list);
    fill();
  }

  function renderMerchantStand(content, panel) {
    const state = isObject(merchantStandState) ? merchantStandState : {}, items = Array.isArray(state.ownItems) ? state.ownItems.slice() : [], { open, done } = standOrders(), level = Number(characterStateFor(MERCHANT_NAME)?.level) || 0, slots = level >= 80 ? 30 : level >= 70 ? 24 : 16;
    const known = Number(state.listingUpdatedAt || state.updatedAt) || 0, jobs = entry(STAND_REQUEST_KEY)?.value?.jobs;
    (Array.isArray(jobs) ? jobs : []).forEach((job) => {
      const answer = done.find((item) => item.id === job.id);
      if (!job.slot && job.op !== "sellto" && job.op !== "buyfrom" && answer?.ok && answer.at > known) items.push({ slot: "trade?", name: job.name, level: job.level, p: job.p, q: job.q, price: job.price, side: job.op === "buy" ? "BUY" : "SELL", want: job.want, giveaway: job.op === "gift" ? job.minutes : null, fresh: true });
    });
    const selling = items.filter((item) => item.side !== "BUY"), worth = selling.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity ?? item.q) || 1), 0), isOpen = state.stand === "Open", priced = items.some((item) => Number(item.price) > 0);
    gxSide(panel, gxPill(isOpen ? "Open" : "Closed", isOpen ? "green" : "red"), gxPill(items.length + " / " + slots + " slots"));
    const top = make("div", { class: "gx-top" }), main = make("div", { class: "gx-main" });
    top.append(make("div", { class: "gx-stats" }, gxStat("Asked for everything", marketGold(worth), "t-gold"), gxStat("Merrit's gift", priced ? isOpen ? "Ready" : "Stand is closed" : "Needs a priced listing", priced && isOpen ? "t-lime" : "t-red", "", true), gxStat("Place", state.map ? `${state.map} ${Math.round(state.x)}, ${Math.round(state.y)}` : "—", "", "", true)),
      gxTabs([["stand", `On the stand (${items.length})`], ["add", "Add items"]], standUi.tab, (tab) => { standUi.tab = gxTab["merchant-stand"] = tab; renderActive(panel); }));
    const news = open.filter((job) => !job.slot);
    if (news.length) main.append(...news.map((job) => make("div", { class: "gx-item now st-item" }, gxPicture(job.name, 32), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: marketLabel(job) + (job.q > 1 ? " × " + formatNumber(job.q) : "") }), make("small", { text: standJobText(job) + (job.op === "buyfrom" ? " · the Merchant travels to the seller after his current job" : job.op === "sellto" ? " · the Merchant brings it there after his current job" : " · goes on the stand when the Merchant has fetched it and finished his job") })), gxButton("Cancel", () => void standCancel(panel, job.id), "small link"))));
    if (done[0] && Date.now() - done[0].at < 600000) main.append(make("div", { class: "gx-strip" }, make("span", { class: done[0].ok ? "t-lime" : "t-red", text: done[0].ok ? "✓ " : "✕ " }), done[0].message));
    if (standUi.tab === "add") standAdd(top, main, panel);
    else standListings(main, panel, items, open);
    content.append(top, main, make("div", { class: "gx-foot" }, gxButton("Open the stand", () => sendMerchantAction(panel, "stand", { operation: "open" }), "small"), gxButton("Close it", () => sendMerchantAction(panel, "stand", { operation: "close" }), "small"), make("span", { class: "gx-grow" }), make("span", { text: "Listings from " + formatTime(state.listingUpdatedAt || state.updatedAt) })));
  }
  function merchantMarketTrendTime(value) {
    const stamp = marketTrendTimestamp(value);
    return stamp ? new Date(stamp).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }) : "—";
  }
  let marketTab = "mine";
  let marketSort = "best";
  let marketSelectedKey = "";
  const marketTrendView = { hideOutliers: true, side: "asks", range: "7d", filter: "all", sort: "deal", query: "", selected: "" };
  const MARKET_RANGES = [["24h", "24 hours", 864e5], ["7d", "7 days", 7 * 864e5], ["30d", "30 days", 30 * 864e5], ["all", "All", Infinity]];
  function marketGold(value) {
    const amount = Number(value);
    if (!Number.isFinite(amount)) return "—";
    for (const [size, unit] of [[1e9, "B"], [1e6, "M"], [1e3, "K"]]) {
      if (Math.abs(amount) >= size) return Number((amount / size).toFixed(Math.abs(amount) >= size * 100 ? 0 : Math.abs(amount) >= size * 10 ? 1 : 2)) + unit;
    }
    return String(Math.round(amount));
  }
  function marketPrice(value, className = "") { return make("span", { class: "mk-gold " + className, title: formatNumber(Math.round(value)) + " gold", text: marketGold(value) }); }
  const marketKey = (item) => [item.name, Number(item.level) || 0, item.p || ""].join("|");
  function marketLabel(item) {
    return (item.p ? String(item.p).replace(/^./, (letter) => letter.toUpperCase()) + " " : "") + merchantLootItemLabel(item.name) + (Number(item.level) > 0 ? " +" + item.level : "");
  }
  /** What an NPC pays for one. The game's own formula, which this page loads for its sprites. */
  function marketVendor(item) {
    try { return Number(window.calculate_item_value({ name: item.name, level: Number(item.level) || 0 })) || 0; } catch (_) { return 0; }
  }
  const marketServer = (stand) => [stand.server?.region, stand.server?.id].filter(Boolean).join(" ") || "Unknown";
  function marketGroups(state) {
    if (state._groups) return state._groups;
    const groups = new Map();
    (Array.isArray(state.playerStands) ? state.playerStands : []).forEach((stand) => (stand.listings || []).forEach((item) => {
      const price = Number(item.pricePerItem ?? item.price);
      if (!item.name || item.want || item.giveaway || !Number.isFinite(price)) return;
      const key = marketKey(item);
      if (!groups.has(key)) groups.set(key, { key, name: item.name, level: Number(item.level) || 0, p: item.p || "", label: marketLabel(item), vendor: marketVendor(item), asks: [], bids: [] });
      groups.get(key)[item.side === "BUY" ? "bids" : "asks"].push({ price, quantity: Math.max(1, Number(item.quantity) || 1), seller: stand.name, server: marketServer(stand),
        place: (stand.map || "?") + " " + stand.x + ", " + stand.y, map: stand.map, x: stand.x, y: stand.y, region: stand.server?.region, realm: stand.server?.id, slot: item.slot, rid: item.rid, seenAt: stand.seenAt || 0 });
    }));
    groups.forEach((group) => {
      group.asks.sort((a, b) => a.price - b.price);
      group.bids.sort((a, b) => b.price - a.price);
    });
    Object.defineProperty(state, "_groups", { value: groups, configurable: true });
    return groups;
  }
  /** Everything in the bank and in the characters' bags. Locked items are left out: they cannot be traded. */
  function marketOwned() {
    const owned = new Map();
    const add = (item) => {
      if (!item?.name || item.l || item.b || item.locked || item.bound) return;
      owned.set(marketKey(item), (owned.get(marketKey(item)) || 0) + (Number(item.q ?? item.quantity) || 1));
    };
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value;
    const saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || {};
    if (Array.isArray(bank?.tabs)) bank.tabs.forEach((tab) => bankTabSlots(tab).forEach(add));
    else Object.keys(saved).filter((key) => /^items\d+$/.test(key) && Array.isArray(saved[key])).forEach((key) => saved[key].forEach(add));
    Array.from(new Set([MERCHANT_NAME, ...TEAM.map((member) => member.name)])).forEach((name) => (characterStateFor(name)?.inventory?.slots || []).forEach(add));
    return owned;
  }
  /** Fills the best buyers first, down to what a vendor would pay anyway. */
  function marketSale(group, count, bids = group.bids) {
    let left = count;
    const fills = [];
    bids.forEach((bid) => {
      const quantity = Math.min(left, bid.quantity);
      if (quantity <= 0 || bid.price <= group.vendor) return;
      fills.push({ ...bid, quantity });
      left -= quantity;
    });
    return { count: count - left, total: fills.reduce((sum, fill) => sum + fill.quantity * fill.price, 0), extra: fills.reduce((sum, fill) => sum + fill.quantity * (fill.price - group.vendor), 0), fills };
  }
  /** Best price over time for one item. History is kept per seller, so two sellers with different prices do not look like a price that jumps. */
  function marketHistoryIndex() {
    const trends = isObject(merchantMarketTrends) ? merchantMarketTrends : {};
    if (trends._index) return trends._index;
    const index = new Map();
    Object.values(trends.listings || {}).forEach((listing) => {
      if (!listing?.name || (listing.currency && listing.currency !== "gold")) return;
      const key = marketKey(listing);
      if (!index.has(key)) index.set(key, { SELL: [], BUY: [] });
      const points = (Array.isArray(listing.priceHistory) ? listing.priceHistory : []).map((point) => ({ at: marketTrendTimestamp(point.at), price: Number(point.price) }))
        .filter((point) => point.at && Number.isFinite(point.price)).sort((a, b) => a.at - b.at);
      const last = marketTrendTimestamp(listing.lastSeenAt) || points[points.length - 1]?.at;
      points.forEach((point, i) => index.get(key)[listing.side === "BUY" ? "BUY" : "SELL"].push({ from: point.at, to: Math.max(point.at, points[i + 1]?.at ?? last) + 150000, price: point.price }));
    });
    Object.defineProperty(trends, "_index", { value: index, configurable: true });
    return index;
  }
  /** Use distinct positive asks so one stand repeating a stack cannot dominate the reference price. */
  function marketOutliers(group, spans, since = 0) {
    const current = group.asks.map(offer => offer.price).filter(price => price > 0);
    const historical = spans.filter(span => span.to >= since && span.price > 0);
    const distinct = new Set(current);
    if (distinct.size < 3) for (const span of historical) distinct.add(span.price);
    const prices = Array.from(distinct).sort((a,b) => a-b);
    if (!prices.length) return null;
    const typical = prices[(prices.length - 1) >> 1];
    const limit = Math.min(typical * 10, prices[0] < 50e9 ? 50e9 : Infinity);
    const slots = group.asks.filter(offer => offer.price >= limit).length;
    const past = historical.filter(span => span.price >= limit).length;
    return slots || past ? { limit, slots, past } : null;
  }
  function marketSeries(key, side, since = 0, limit = Infinity) {
    const spans = (marketHistoryIndex().get(key)?.[side] || []).filter((span) => span.to >= since && span.price < limit);
    const times = Array.from(new Set(spans.flatMap((span) => [Math.max(span.from, since), span.to]))).sort((a, b) => a - b);
    const series = [];
    times.forEach((at) => {
      const prices = spans.filter((span) => span.from <= at && at < span.to).map((span) => span.price);
      const price = prices.length ? (side === "BUY" ? Math.max(...prices) : Math.min(...prices)) : null;
      if (!series.length || series[series.length - 1].price !== price) series.push({ at, price });
    });
    return series;
  }
  /** The price it had for half of the time. */
  function marketUsual(key, side = "SELL", since = 0, limit = Infinity) {
    const series = marketSeries(key, side, since, limit);
    const spans = series.slice(0, -1).map((point, i) => ({ price: point.price, ms: series[i + 1].at - point.at })).filter((span) => span.price !== null).sort((a, b) => a.price - b.price);
    const total = spans.reduce((sum, span) => sum + span.ms, 0);
    let passed = 0;
    return { price: spans.find((span) => (passed += span.ms) >= total / 2)?.price ?? null, ms: total };
  }
  /** Reasons to buy the cheapest one now, best first. */
  function marketDeals(group) {
    const ask = group.asks[0];
    if (!ask) return [];
    const deals = [];
    if (ask.price < group.vendor) deals.push({ profit: (group.vendor - ask.price) * ask.quantity, text: "Vendor pays " + marketGold(group.vendor), kind: "profit" });
    const bid = group.bids.find((candidate) => candidate.seller !== ask.seller);
    if (bid && bid.price > ask.price) deals.push({ profit: (bid.price - ask.price) * Math.min(ask.quantity, bid.quantity), text: bid.seller + " (" + bid.server + ") pays " + marketGold(bid.price), kind: "profit" });
    const limit = marketOutliers(group, marketHistoryIndex().get(group.key)?.SELL || [])?.limit;
    const usual = marketUsual(group.key, "SELL", 0, limit);
    if (usual.price && usual.ms > 6 * 36e5 && ask.price <= usual.price * 0.75) deals.push({ profit: 0, saving: 1 - ask.price / usual.price, text: Math.round((1 - ask.price / usual.price) * 100) + "% below usual", kind: "cheap" });
    return deals.sort((a, b) => b.profit - a.profit);
  }
  /** Orders the Merchant to bring something to a buyer, on whatever server he is. Asks how many first. */
  function marketSellTo(panel, group, offer, count) {
    const most = Math.min(count, offer.quantity), answer = window.prompt(`Sell ${group.label} to ${offer.seller} on ${offer.server} for ${formatNumber(offer.price)} each.\nHow many? (up to ${formatNumber(most)}, ${marketGold(most * offer.price)} gold in all)\n\nThe Merchant takes them out of the bank, goes there, sells and comes back.`, String(most));
    const quantity = Math.min(most, Math.floor(Number(answer) || 0));
    if (quantity > 0) void standSend(panel, { op: "sellto", name: group.name, level: group.level, p: group.p, q: quantity, price: offer.price, buyer: offer.seller, region: offer.region, server: offer.realm, map: offer.map, x: offer.x, y: offer.y });
  }
  /** Group matching offers while retaining each source slot for purchase verification. */
  function marketBook(offers) {
    const rows = new Map();
    for (const offer of offers) {
      const key = JSON.stringify([offer.seller, offer.server, offer.price]);
      const row = rows.get(key);
      if (!row) rows.set(key, { ...offer, slots: 1, listings: [offer] });
      else {
        row.quantity += offer.quantity;
        row.slots++;
        row.listings.push(offer);
      }
    }
    return Array.from(rows.values());
  }
  /** Use the fewest slots, with a partial last stack when necessary. */
  function marketPurchaseParts(offer, quantity) {
    const parts = [];
    for (const listing of offer.listings.slice().sort((a, b) => b.quantity - a.quantity)) {
      const q = Math.min(quantity, listing.quantity);
      parts.push({ tradeSlot: listing.slot, rid: listing.rid, q });
      quantity -= q;
      if (!quantity) break;
    }
    return parts;
  }
  const marketCart = new Map();
  let marketCheckoutBusy = false;

  const MARKET_CART_KEY = MERCHANT_NAME + ".MerchantStand.cart";
  let marketCartRaw = null, marketCartApplied = 0;

  /** Store only quoted slots, never the rest of the market or executable stand orders. */
  function marketCartRecord(lines) {
    return { updatedAt: Date.now(), items: [...lines.values()].map(({ group, offer, job }) => ({
      name: group.name, level: group.level, p: group.p, label: group.label, q: job.q,
      seller: offer.seller, region: offer.region, realm: offer.realm, map: offer.map,
      x: offer.x, y: offer.y, price: offer.price,
      listings: offer.listings.map(({ slot, rid, quantity }) => ({ slot, rid, quantity }))
    })) };
  }

  function marketCartApply(snapshot, sequence = ++snapshotSequence) {
    marketCartApplied = sequence;
    const raw = signedOut() ? null : snapshot.entries?.[MARKET_CART_KEY] ?? null;
    if (raw === marketCartRaw) return;
    const saved = parseJson(raw), restored = new Map();
    for (const item of Array.isArray(saved?.items) ? saved.items : []) {
      if (!item?.name || !item.seller || !item.region || !item.realm || item.realm === "PVP" || !item.map ||
          !Number.isSafeInteger(item.q) || item.q < 1 || !Number.isSafeInteger(item.price) || item.price < 1 ||
          !Number.isSafeInteger(item.price * item.q) || !Array.isArray(item.listings) ||
          item.listings.some(row => !row || !/^trade[0-9]+$/.test(row.slot) || !Number.isSafeInteger(row.quantity) || row.quantity < 1)) continue;
      const { name, level, p, label, q, ...offer } = item;
      const group = { name, level, p, label, key: marketKey(item) };
      offer.server = offer.region + " " + offer.realm;
      offer.quantity = offer.listings.reduce((sum, listing) => sum + listing.quantity, 0);
      if (q > offer.quantity) continue;
      restored.set(marketCartKey(group, offer), { group, offer, job: marketBuyJob(group, offer, q) });
    }
    marketCartRaw = raw;
    marketCart.clear();
    for (const [key, line] of restored) marketCart.set(key, line);
    marketCartRefresh();
    document.querySelectorAll("dialog.mk-cart[open]").forEach(dialog => dialog.cartDraw?.());
  }

  async function marketCartSave(panel, key, line) {
    if (signedOut() || marketCheckoutBusy) return;
    const next = new Map(marketCart);
    if (line) next.set(key, line);
    else if (key) next.delete(key);
    else next.clear();
    marketCheckoutBusy = true;
    const controls = [...document.querySelectorAll(".mk-cart-add, .mk-cart-button, dialog.mk-cart button")].filter(node => !node.disabled);
    controls.forEach(node => { node.disabled = true; });
    document.querySelectorAll(".mk-cart-button").forEach(node => node.textContent = "Saving cart…");
    try {
      const snapshot = await writeEntries({ [MARKET_CART_KEY]: marketCartRecord(next) }, { [MARKET_CART_KEY]: marketCartRaw });
      marketCartApply(snapshot);
    } catch (error) {
      await readSnapshot().then(snapshot => marketCartApply(snapshot)).catch(() => {});
      const message = error.message || "Could not save the cart.";
      statusNode(panel, message, true);
      const note = panel.querySelector("dialog.mk-cart [role=status]");
      if (note) note.textContent = message;
    } finally {
      marketCheckoutBusy = false;
      controls.forEach(node => { if (node.isConnected && !signedOut()) node.disabled = false; });
      marketCartRefresh();
      if (!marketCart.size) document.querySelectorAll("dialog.mk-cart[open]").forEach(dialog => dialog.cartDraw?.());
    }
  }

  function marketCartTotal(lines) {
    return lines.reduce((sum, { job }) => sum + job.price * job.q, 0);
  }

  function marketCartKey(group, offer) {
    return JSON.stringify([group.key, offer.server, offer.seller, offer.price]);
  }

  function marketCartLabel() {
    return "Cart (" + marketCart.size + ")" + (marketCart.size ? " · " + marketGold(marketCartTotal([...marketCart.values()])) + " g" : "");
  }

  function marketCartRefresh() {
    document.querySelectorAll(".mk-cart-button").forEach(node => node.textContent = marketCartLabel());
    document.querySelectorAll(".mk-cart-add").forEach(node => node.textContent = marketCart.has(node.dataset.cartKey) ? "Edit cart" : "+ Cart");
  }

  function marketCartButton(panel) {
    const button = themedButton(marketCartLabel(), () => marketCartOpen(panel), "primary");
    button.classList.add("mk-cart-button");
    return loginOnly(button);
  }

  function marketBuyJob(group, offer, q) {
    return { op: "buyfrom", name: group.name, level: group.level, p: group.p, q, price: offer.price,
      seller: offer.seller, region: offer.region, server: offer.realm, map: offer.map, x: offer.x, y: offer.y,
      parts: marketPurchaseParts(offer, q) };
  }

  function marketCartEdit(panel, group, offer) {
    if (marketCheckoutBusy || signedOut()) return;
    const key = marketCartKey(group, offer), current = marketCart.get(key);
    const q = offer.quantity === 1 && !current ? 1 : Number(window.prompt("Cart quantity for " + group.label + " from " + offer.seller +
      " on " + offer.server + " at " + formatNumber(offer.price) + " gold each (1–" + offer.quantity + ")", String(current?.job.q || 1)));
    if (!Number.isSafeInteger(q) || q < 1 || q > offer.quantity || !Number.isSafeInteger(q * offer.price)) return;
    const job = marketBuyJob(group, offer, q);
    return marketCartSave(panel, key, { group, offer, job });
  }

  function marketCartPlan(lines = marketCart.values()) {
    const servers = new Map();
    for (const line of lines) {
      const key = line.offer.server;
      if (!servers.has(key)) servers.set(key, []);
      servers.get(key).push(line);
    }
    for (const lines of servers.values()) lines.sort((a, b) => a.job.seller.localeCompare(b.job.seller));
    return servers;
  }

  /** Queue only confirmed lines and save the remainder in the same guarded storage update. */
  async function marketCartSend(lines) {
    activeSnapshot = await readSnapshot();
    const jobs = standOrders().open;
    if (jobs.length + lines.length > 60) throw new Error("There is room for " + Math.max(0, 60 - jobs.length) + " more orders. Remove items or wait for pending orders.");
    const at = Date.now(), cart = "cart:" + at + ":" + Math.floor(Math.random() * 1000000);
    for (const { job } of lines) {
      if (jobs.some(other => marketPurchaseConflict(other, job))) throw new Error("A slot from " + job.seller + " is already queued or repeated. Review the cart and pending orders.");
      jobs.push({ ...job, cart, at, id: cart + ":" + jobs.length });
    }
    if (signedOut()) throw new Error("Sign in to check out.");
    const selected = new Set(lines.map(line => line.original || line));
    const remaining = [...marketCart.values()].filter(line => !selected.has(line));
    const snapshot = await writeEntries({ [STAND_REQUEST_KEY]: { jobs, updatedAt: at }, [MARKET_CART_KEY]: marketCartRecord(remaining) },
      { [STAND_REQUEST_KEY]: activeSnapshot.entries?.[STAND_REQUEST_KEY] ?? null, [MARKET_CART_KEY]: marketCartRaw });
    marketCartApply(snapshot);
  }

  function marketPurchaseConflict(other, job) {
    return other.op === "buyfrom" && other.seller === job.seller && (other.parts || [other]).some(old =>
      (job.parts || [job]).some(part => part.tradeSlot === old.tradeSlot));
  }

  /** Reserve each slot once, including orders already in the Merchant's queue. */
  function marketAlternatives(lines, available, groups, pending, now) {
    const taken = new Set(), planned = new Set(available.map(line => line.offer.server));
    const reserve = job => {
      if (job.op === "buyfrom") for (const part of job.parts || [job]) taken.add(job.seller + "|" + part.tradeSlot);
    };
    pending.forEach(reserve);
    available.forEach(line => reserve(line.job));
    const missing = lines.filter(line => !available.includes(line)).sort((a, b) => a.job.price - b.job.price || b.job.q - a.job.q);
    const choices = [];
    for (const original of missing) {
      const { job, group } = original;
      const asks = groups.get(group.key)?.asks || [];
      const offers = marketBook(asks.filter(row =>
        row.seller && row.seller !== job.seller && row.seller !== MERCHANT_NAME && row.region && row.realm && row.realm !== "PVP" &&
        row.map && /^trade[0-9]+$/.test(row.slot) && !taken.has(row.seller + "|" + row.slot) &&
        Number.isSafeInteger(row.price) && row.price > 0 && row.price <= job.price &&
        (!row.seenAt || now - row.seenAt <= 300000 && row.seenAt <= now + 60000)
      )).filter(row => row.quantity >= job.q);
      offers.sort((a, b) => a.price - b.price || Number(planned.has(b.server)) - Number(planned.has(a.server)) || a.slots - b.slots);
      const offer = offers[0];
      if (!offer) continue;
      const replacement = marketBuyJob(group, offer, job.q);
      reserve(replacement);
      planned.add(offer.server);
      choices.push({ original, group, offer, job: replacement });
    }
    return choices;
  }

  /** The check endpoint has just refreshed this snapshot. Avoid another download if it is already open. */
  async function marketReplacementQuotes(lines, available) {
    const cached = merchantMarketState;
    const since = cached?.source === "realm" && cached.playerStands?.length ? merchantMarketStandsAt : 0;
    const response = await fetch(MERCHANT_MARKET_ENDPOINT + "?since=" + since, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok || data.source !== "realm" || !data.updatedAt) throw new Error("Could not check other sellers.");
    const state = data.unchanged && data.updatedAt === since ? cached : data;
    if (!Array.isArray(state?.playerStands)) throw new Error("Could not check other sellers.");
    return marketAlternatives(lines, available, marketGroups(state), standOrders().open, data.updatedAt);
  }

  /** Alternatives are temporary until the final confirmation. Closing this review cancels checkout. */
  function marketReviewReplacements(panel, choices) {
    return new Promise(resolve => {
      const dialog = make("dialog", { class: "mk-cart", "aria-label": "Other sellers" });
      const list = make("div", { class: "mk-cart-list" });
      const total = make("strong", { class: "mk-gold" });
      const skip = themedButton("Skip replacements", () => dialog.close("skip"));
      const use = themedButton("Use selected", () => dialog.close("use"), "primary");
      const selected = new Set();
      function update() {
        use.disabled = !selected.size;
        total.textContent = selected.size + " selected · " + formatNumber(marketCartTotal([...selected])) + " gold";
      }
      for (const choice of choices) {
        const { job, group, offer, original } = choice;
        const saving = (original.job.price - job.price) * job.q;
        const input = make("input", { type: "checkbox", style: { accentColor: "var(--gx-lime)" } });
        input.addEventListener("change", () => {
          if (input.checked) selected.add(choice);
          else selected.delete(choice);
          update();
        });
        list.append(make("label", { class: "mk-order", style: { cursor: "pointer" } }, input,
          make("div", { class: "mk-name", style: { flex: "1" } },
            make("strong", { text: formatNumber(job.q) + " × " + group.label }),
            make("div", { class: "mk-dim", text: original.job.seller + " · " + original.offer.server + " · " + formatNumber(original.job.price) + " each" }),
            make("div", { style: { color: "var(--gx-lime)" }, text: "→ " + job.seller + " · " + offer.server + " · " + formatNumber(job.price) + " each" })),
          make("div", {}, make("strong", { class: "mk-gold", text: formatNumber(job.price * job.q) + " g" }),
            make("div", { class: "mk-dim", text: saving ? "Save " + formatNumber(saving) + " g" : "Same price" }))));
      }
      update();
      dialog.append(make("div", { class: "mk-header-row" }, make("strong", { text: "Other sellers" }),
        themedButton("Cancel checkout", () => dialog.close("cancel"))),
        make("div", { class: "mk-dim", text: "Choose replacements for unavailable items. Unchecked items stay in your cart. You’ll confirm the full total next." }),
        list, make("div", { class: "mk-header-row" }, total, make("div", { class: "mk-cart-actions" }, skip, use)));
      dialog.addEventListener("close", () => {
        dialog.remove();
        resolve(dialog.returnValue === "use" ? [...selected] : dialog.returnValue === "skip" ? [] : null);
      }, { once: true });
      panel.append(dialog);
      dialog.showModal();
    });
  }

  function marketCartOpen(panel) {
    if (signedOut() || marketCheckoutBusy) return;
    const dialog = make("dialog", { class: "mk-cart", "aria-label": "Shopping cart" });
    const close = themedButton("Back to market", () => dialog.close());
    const list = make("div", { class: "mk-cart-list" });
    const note = make("div", { class: "mk-dim", role: "status" });
    const total = make("strong", { class: "mk-gold" });
    const clear = themedButton("Clear cart", () => {
      if (!marketCheckoutBusy && window.confirm("Remove all items from the cart?")) void marketCartSave(panel);
    });
    const problems = new Map();
    async function check(lines, verifyOnly = false) {
      note.textContent = "Checking prices and stock with the market…";
      const response = await fetch(MERCHANT_MARKET_ENDPOINT + "/check", {
        method: "POST", headers: { "Content-Type": "application/json" }, cache: "no-store",
        body: JSON.stringify({ jobs: lines.map(line => line.job) })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok || !Array.isArray(result.issues) || result.issues.length !== lines.length ||
          result.issues.some(issue => issue !== null && (typeof issue !== "string" || !issue)))
        throw new Error(result.error || "Could not verify the market. Try again shortly.");
      if (verifyOnly) return result.issues.every(issue => issue === null);
      problems.clear();
      result.issues.forEach((issue, i) => { if (issue) problems.set(JSON.stringify(lines[i].job), issue); });
      draw();
      const available = lines.filter((line, i) => result.issues[i] === null);
      if (problems.size) {
        note.textContent = available.length
          ? "Available now for " + formatNumber(marketCartTotal(available)) + " gold. Highlighted items will stay in the cart."
          : "Nothing available. Your cart is saved for later.";
        list.querySelector(".mk-cart-issue")?.scrollIntoView({ block: "nearest" });
      }
      return available;
    }
    const checkout = loginOnly(themedButton("Check out", async () => {
      if (signedOut() || marketCheckoutBusy || !marketCart.size) return;
      const lines = [...marketCartPlan().values()].flat();
      marketCheckoutBusy = true;
      list.inert = true;
      checkout.disabled = clear.disabled = close.disabled = true;
      let sending = false, ordered = 0;
      try {
        let available = await check(lines);
        const checkedAt = Date.now();
        if (available.length < lines.length) {
          const previous = note.textContent;
          note.textContent = "Looking for other sellers at the same price or less…";
          let choices;
          try {
            choices = await marketReplacementQuotes(lines, available);
          } catch {
            note.textContent = previous + " Could not check other sellers.";
          }
          if (choices) note.textContent = previous + (choices.length ? "" : " No matching replacements found.");
          if (choices?.length) {
            const accepted = await marketReviewReplacements(panel, choices);
            if (!accepted) return;
            available = [...marketCartPlan([...available, ...accepted]).values()].flat();
          }
        }
        if (!available.length) return;
        const cost = marketCartTotal(available);
        if (!Number.isSafeInteger(cost)) throw new Error("Total too large. Remove items to continue.");
        const servers = new Set(available.map(line => line.offer.server)).size;
        const skipped = lines.length - available.length;
        const summary = skipped ? "Buy " + available.length + " of " + lines.length + " orders now?\n" + available.slice(0, 6).map(({ group, job }) => job.q + " × " + group.label + " from " + job.seller).join("\n") +
          (available.length > 6 ? "\n… and " + (available.length - 6) + " more" : "") + "\n\n" + skipped +
          (skipped === 1 ? " unavailable order stays" : " unavailable orders stay") + " in your cart.\n" : "Place " + available.length + (available.length === 1 ? " order?\n" : " orders?\n");
        if (!window.confirm(summary + "Total: " + formatNumber(cost) + " gold across " + servers + (servers === 1 ? " server." : " servers.") +
            "\n\nThe Merchant may withdraw bank gold and will verify each slot again on arrival. Completed purchases are kept.")) return;
        if ((available.some(line => line.original) || Date.now() - checkedAt > 15000) && !await check(available, true)) {
          note.textContent = "Availability changed while you were confirming. Nothing ordered. Check out again to review the new total.";
          return;
        }
        sending = true;
        note.textContent = "Sending orders…";
        await marketCartSend(available);
        ordered = available.length;
      } catch (error) {
        await readSnapshot().then(snapshot => marketCartApply(snapshot)).catch(() => {});
        note.textContent = (error.message || "Checkout could not be confirmed.") + (sending ? " Check Merchant Stand before retrying." : " Nothing ordered.");
        return;
      } finally {
        marketCheckoutBusy = false;
        list.inert = false;
        checkout.disabled = clear.disabled = !marketCart.size;
        close.disabled = false;
      }
      const message = ordered + (ordered === 1 ? " order queued." : " orders queued.");
      if (marketCart.size) {
        note.textContent = message + " Unavailable items are saved here for later.";
        return;
      }
      dialog.close();
      renderActive(panel);
      statusNode(panel, message + " Check Merchant Stand for results.");
    }, "primary"));
    function draw() {
      marketCartRefresh();
      const servers = marketCartPlan(), cost = marketCartTotal([...marketCart.values()]);
      list.replaceChildren();
      for (const [server, lines] of servers) {
        list.append(make("div", { class: "mk-header-row mk-cart-server" }, make("strong", { text: server }), formatNumber(marketCartTotal(lines)) + " gold"));
        for (const { group, offer, job } of lines) {
          const issue = problems.get(JSON.stringify(job));
          const edit = themedButton("Edit", () => marketCartEdit(panel, group, offer));
          const remove = themedButton("Remove", () => marketCartSave(panel, marketCartKey(group, offer)));
          list.append(make("div", { class: "mk-order", style: issue ? { borderColor: "#ff947d" } : {} },
            gameIcon(gameCatalogItem(group.name)?.skin || group.name, "m-listing-icon", { name: group.name, level: group.level }),
            make("div", { class: "mk-name", style: { flex: "1" } }, make("strong", { text: formatNumber(job.q) + " × " + group.label }),
              make("div", { class: "mk-dim", text: job.seller + " · " + formatNumber(job.price) + " each" }),
              issue ? make("div", { class: "mk-cart-issue", style: { color: "#ffab91", whiteSpace: "normal" }, text: issue }) : null),
            make("strong", { class: "mk-gold", text: formatNumber(job.price * job.q) + " g" }), make("div", { class: "mk-cart-actions" }, edit, remove)));
        }
      }
      total.textContent = formatNumber(cost) + " gold · " + servers.size + (servers.size === 1 ? " server" : " servers");
      note.textContent = !marketCart.size ? "Your cart is empty. Use + Cart beside a seller to add items." :
        !Number.isSafeInteger(cost) ? "Total too large. Remove items to continue." : "Checkout checks prices and stock before sending the Merchant.";
      clear.disabled = marketCheckoutBusy || !marketCart.size;
      checkout.disabled = marketCheckoutBusy || !marketCart.size || !Number.isSafeInteger(cost);
    }
    dialog.cartDraw = draw;
    dialog.append(make("div", { class: "mk-header-row" }, make("strong", { text: "Shopping cart" }), close), list, note,
      make("div", { class: "mk-header-row" }, total, make("div", { class: "mk-cart-actions" }, clear, checkout)));
    dialog.addEventListener("cancel", event => { if (marketCheckoutBusy) event.preventDefault(); });
    dialog.addEventListener("close", () => dialog.remove(), { once: true });
    panel.append(dialog);
    draw();
    dialog.showModal();
  }

  function marketOffers(panel, group, side, count, orders = marketBook(group[side])) {
    const bids = side === "bids";
    const held = bids && count ? standStock().get(group.key) : null;
    const stock = held ? Math.min(count, held.bag + held.bank) : 0;
    const table = make("div", { class: "mk-orders" });
    const open = standOrders().open;
    for (const offer of orders) {
      const slot = offer;
      const age = offer.seenAt ? Math.max(0, Math.floor((Date.now() - offer.seenAt) / 60000)) : null;
      const info = make("div", { class: "mk-name" },
        make("div", { class: "mk-line" }, make("strong", { text: offer.seller }), make("span", { class: "mk-chip", text: offer.server })),
        make("div", { class: "mk-dim" }, marketPrice(offer.price, bids ? "" : "mk-ask"), " each · " + (bids ? "Wants " : "Stock ") +
          formatNumber(offer.quantity) + (offer.slots > 1 ? " (" + offer.slots + " slots)" : "") + " · " + offer.place +
          (age === null ? "" : age ? " · " + age + "m ago" : " · just seen")));
      const line = make("div", { class: "mk-order" }, info);
      let button;
      if (!bids) {
        const ordered = open.some(job => job.op === "buyfrom" && job.seller === slot.seller && (job.parts || [job]).some(part => offer.listings.some(listing => listing.slot === part.tradeSlot)));
        button = themedButton(ordered ? "Ordered" : "Buy", () => {
          if (signedOut() || button.disabled) return;
          const q = slot.quantity === 1 ? 1 : Number(window.prompt("How many " + group.label + " from " + slot.seller + " (1–" + slot.quantity + " across " + offer.slots + (offer.slots === 1 ? " slot" : " slots") + ")?", "1"));
          if (!Number.isSafeInteger(q) || q < 1 || q > slot.quantity || !Number.isSafeInteger(q * slot.price)) return;
          const job = marketBuyJob(group, offer, q), parts = job.parts;
          if (!window.confirm("Buy " + q + " × " + group.label + " from " + slot.seller + " on " + slot.server + " for " +
            formatNumber(q * slot.price) + " gold total across " + parts.length + (parts.length === 1 ? " slot?" : " slots?") + "\n\nThe Merchant will use bank gold if needed and verify each slot on arrival. Purchases are made one slot at a time. If a later slot changes, completed purchases stand.")) return;
          button.disabled = true;
          void standSend(panel, job)
            .finally(() => { if (button.isConnected && !signedOut()) button.disabled = false; });
        }, "primary");
        if (ordered || !slot.region || !slot.realm || slot.realm === "PVP" || slot.seller === MERCHANT_NAME || !slot.map || !slot.slot || !(slot.price > 0)) {
          button.disabled = true;
          button.title = ordered ? "Purchase already queued" : "Unavailable listing or server";
        }
      } else {
        const ordered = open.some(job => job.op === "sellto" && job.buyer === offer.seller && job.name === group.name);
        const amount = Math.min(stock, offer.quantity);
        button = themedButton(ordered ? "Ordered" : amount ? "Sell " + formatNumber(amount) : "Sell", () => {
          if (!signedOut() && !button.disabled) marketSellTo(panel, group, offer, stock);
        }, "primary");
        if (ordered || !amount || !offer.realm || offer.realm === "PVP") {
          button.disabled = true;
          button.title = ordered ? "Order already queued" : !amount ? "No tradable stock in the bank or Merchant bag" : "Unavailable on this server";
        }
      }
      if (bids) line.append(loginOnly(button));
      else {
        const key = marketCartKey(group, offer);
        const add = themedButton(marketCart.has(key) ? "Edit cart" : "+ Cart", () => marketCartEdit(panel, group, offer));
        add.classList.add("mk-cart-add");
        add.dataset.cartKey = key;
        add.disabled = button.disabled;
        add.title = button.title;
        line.append(make("div", { class: "mk-cart-actions" }, loginOnly(add), loginOnly(button)));
      }
      table.append(line);
    }
    if (!orders.length) table.append(make("div", { class: "mk-dim", text: bids ? "No active buyers" : "No active sellers" }));
    return table;
  }
  function marketInput(className, value, placeholder, onInput) {
    const input = make("input", { class: "mk-control " + className, type: "search", placeholder, "aria-label": placeholder });
    input.value = value;
    input.addEventListener("input", () => onInput(input.value));
    return input;
  }
  function marketSelect(label, options, value, onChange) {
    const select = make("select", { class: "mk-control", "aria-label": label });
    options.forEach(([id, text]) => select.append(make("option", { value: id, text })));
    select.value = value;
    select.addEventListener("change", () => onChange(select.value));
    return select;
  }
  /** Redraws in place and keeps the cursor in the search box and list scroll position. */
  function marketRedraw(content, draw) {
    const active = document.activeElement;
    const caret = content.contains(active) && active.type === "search" ? active.selectionStart : null;
    const scroll = content.scrollTop;
    const listScroll = content.querySelector(".mk-list")?.scrollTop || 0;
    const detailScroll = content.querySelector(".mk-detail")?.scrollTop || 0;
    content.replaceChildren();
    draw();
    content.scrollTop = scroll;
    const nextList = content.querySelector(".mk-list");
    if (nextList) nextList.scrollTop = listScroll;
    const nextDetail = content.querySelector(".mk-detail");
    if (nextDetail) nextDetail.scrollTop = detailScroll;
    if (caret === null) return;
    const next = content.querySelector("input[type=search]");
    next?.focus({ preventScroll: true });
    next?.setSelectionRange(caret, caret);
  }
  /** Counts Player Market sellable and bargain opportunities for the popup button badge. */
  function marketPopupCounts(state) {
    const safeState = isObject(state) ? state : {};
    const groups = Array.from(marketGroups(safeState).values());
    const owned = marketOwned();
    const mine = groups.filter((group) => owned.has(group.key) && marketSale(group, owned.get(group.key)).count > 0).length;
    const bargains = groups.filter((group) => marketDeals(group).length > 0).length;
    const stands = Array.isArray(safeState.playerStands) ? safeState.playerStands : [];
    return { mine, bargains, total: mine + bargains, stands: stands.length };
  }
  /** Opens the draggable, resizable Player Market floating window. */
  function openPlayerMarketModal() {
    openDashboard("merchant-market");
  }
  /** Items that players offer for another item, the ones he can fill first. */
  function marketTrades(stands, owned, server, query) {
    const worth = (item, amount) => standPrices({ name: item.name, level: item.level || 0, p: "" }).options[0].price * amount;
    const have = (want) => Array.from(owned).reduce((sum, [key, count]) => { const [name, level, p] = key.split("|"); return sum + (name === want.name && Number(level) >= (want.level || 0) && (!want.p || p === want.p) ? count : 0); }, 0);
    return stands.filter((stand) => !server || marketServer(stand) === server).flatMap((stand) => (stand.trades || []).map((offer) => ({ stand, offer, owned: have(offer.want) })))
      .filter(({ stand, offer }) => !query || [stand.name, offer.name, offer.want.name, marketLabel(offer), marketLabel(offer.want)].some((text) => String(text).toLowerCase().includes(query)))
      .map((row) => ({ ...row, gain: worth(row.offer, row.offer.quantity) - worth(row.offer.want, row.offer.want.q) })).sort((a, b) => (b.owned >= b.offer.want.q) - (a.owned >= a.offer.want.q) || b.gain - a.gain);
  }
  function marketTradeRow({ stand, offer, owned, gain }) {
    const side = (item, amount) => [gameIcon(gameCatalogItem(item.name)?.skin || item.name, "m-listing-icon", { name: item.name, level: item.level }), make("strong", { text: (amount > 1 ? formatNumber(amount) + " × " : "") + marketLabel(item) })];
    return make("div", { class: "mk-row" }, make("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 10px", padding: "8px 10px" } }, make("span", { class: "mk-dim", text: "You get" }), ...side(offer, offer.quantity), make("span", { class: "mk-dim", text: "for" }), ...side(offer.want, offer.want.q),
      make("span", { class: "mk-chip " + (owned >= offer.want.q ? "is-deal" : "is-high"), text: owned >= offer.want.q ? "Can fill" : "Missing item" }),
      standLevels(offer.want.name) && offer.want.level > 0 ? make("span", { class: "mk-dim", text: "or higher" }) : null, make("div", { class: "mk-figure", style: { marginLeft: "auto" } }, make("div", { class: gain > 0 ? "mk-up" : "mk-dim", text: gain > 0 ? "about +" + marketGold(gain) + " for you" : gain < 0 ? "about −" + marketGold(-gain) + " for you" : "about even", title: "Compares the usual or lowest prices of both" })),
      make("div", { class: "mk-dim", style: { flexBasis: "100%" }, text: `${stand.name} · ${marketServer(stand)} · ${stand.map || "?"} ${stand.x}, ${stand.y}${stand.seenAt ? " · seen " + merchantDuration(Date.now() - stand.seenAt) + " ago" : ""} · ${owned >= offer.want.q ? "You have " + formatNumber(owned) : owned ? "You have only " + formatNumber(owned) : "You do not have it"}` })));
  }
  function renderRealmMarket(content, panel, options = {}) {
    const state = isObject(merchantMarketState) ? merchantMarketState : {};
    const stands = Array.isArray(state.playerStands) ? state.playerStands : [];
    const redraw = () => marketRedraw(content, () => renderRealmMarket(content, panel, options));
    const owned = marketOwned();
    const { server } = merchantMarketFilter;
    const here = offers => server ? offers.filter(offer => offer.server === server) : offers;
    const groups = Array.from(marketGroups(state).values(), group => server ? { ...group, asks: here(group.asks), bids: here(group.bids) } : group);
    const query = merchantMarketFilter.query.trim().toLowerCase();
    const mine = groups.filter((group) => owned.has(group.key)).map((group) => ({ group, count: owned.get(group.key), sale: marketSale(group, owned.get(group.key)) })).filter(({ sale }) => sale.count);
    const bargains = groups.map((group) => ({ group, deals: marketDeals(group) })).filter(({ deals }) => deals.length);
    const trades = marketTrades(stands, owned, server, query);
    const tabs = [["mine", "Sell mine", mine.length], ["deals", "Bargains", bargains.length], ["asks", "For sale", groups.filter((group) => here(group.asks).length).length], ["bids", "Wanted", groups.filter((group) => here(group.bids).length).length], ["trades", "Trades", trades.length]];
    const rows = marketTab === "mine" ? mine : marketTab === "deals" ? bargains : marketTab === "trades" ? [] : groups.filter((group) => here(group[marketTab]).length).map((group) => ({ group }));
    const value = ({ group, sale, deals }) => (sale ? sale.total : deals ? deals[0].profit || deals[0].saving : here(group[marketTab])[0].price);
    const found = rows.filter(({ group }) => !query || [group.label, group.name, ...group.asks.concat(group.bids).map((offer) => offer.seller)].some((text) => String(text).toLowerCase().includes(query)))
      .sort((a, b) => (marketSort === "name" ? 0 : marketSort === "low" ? value(a) - value(b) : value(b) - value(a)) || a.group.label.localeCompare(b.group.label) || a.group.level - b.group.level);
    const body = make("div", { class: options.embedded ? "mk" : "m-body mk" });
    const total = mine.reduce((sum, { sale }) => sum + sale.total, 0);
    const history = (key) => {
      if (key) Object.assign(marketTrendView, { selected: key, filter: "all", query: "", side: "asks" });
      const target = openDashboard("merchant-market-trends");
      if (target?.querySelector(".mk-split")) {
        renderActive(target);
        target.querySelector(".mk-item.is-active")?.scrollIntoView({ block: "nearest" });
      }
    };
    const summary = make("div", { class: "mk-facts mk-kpis" });
    const listings = groups.reduce((sum, group) => sum + group.asks.length + group.bids.length, 0);
    for (const [label, value] of [["On offer for your items", marketGold(total) + " gold"], ["Underpriced bargains", bargains.length + " deals"], ["Live trade volume", formatNumber(listings) + " listings"]]) {
      summary.append(make("div", { class: "mk-fact" }, make("span", { class: "mk-fact-label", text: label }), make("strong", { class: "mk-fact-val", text: value })));
    }
    body.append(make("div", { class: "mk-header-row" },
      make("div", { class: "mk-subtitle", text: stands.length + " stands on " + new Set(stands.map(marketServer)).size + " servers · updated " + merchantMarketTrendTime(state.updatedAt) }),
      make("div", { class: "mk-cart-actions" }, marketCartButton(panel), options.embedded ? null : themedButton("Price history ↗", () => history(marketSelectedKey)))), summary);
    const tabBar = make("div", { class: "mk-tabs", role: "tablist" });
    tabs.forEach(([id, text, amount]) => {
      const tab = make("button", { type: "button", role: "tab", class: marketTab === id ? "is-active" : "", "aria-selected": String(marketTab === id) }, text + " ", make("small", { text: String(amount) }));
      tab.addEventListener("click", () => { marketTab = id; merchantMarketLimit = 60; redraw(); content.scrollTop = 0; content.querySelectorAll(".mk-list,.mk-detail").forEach(node => node.scrollTop = 0); });
      tabBar.append(tab);
    });
    const bar = make("div", { class: "mk-bar" }, marketInput("m-market-search", merchantMarketFilter.query, "Search item or player", (text) => { merchantMarketFilter.query = text; merchantMarketLimit = 60; redraw(); }),
      marketSelect("Server", [["", "All servers"], ...Array.from(new Set(stands.map(marketServer))).sort().map((name) => [name, name])], server, (next) => { merchantMarketFilter.server = next; redraw(); }),
      marketSelect("Sort", [["best", marketTab === "mine" ? "Most gold" : marketTab === "deals" ? "Best deal" : "Highest price"], ["low", marketTab === "mine" ? "Least gold" : marketTab === "deals" ? "Smallest deal" : "Lowest price"], ["name", "Name"]], marketSort, (next) => { marketSort = next; redraw(); }));
    body.append(tabBar, bar);
    const list = make("div", { class: "mk-list" });
    const detail = make("section", { class: "mk-detail", "aria-label": "Order inspector" });
    if (marketTab === "trades") {
      list.append(...trades.map(marketTradeRow));
      body.append(list);
    } else {
      body.append(make("div", { class: "mk-split mk-player" }, make("div", { class: "mk-list-shell" }, list), detail));
    }
    if (!found.length && !(marketTab === "trades" && trades.length)) {
      list.append(make("div", { class: "m-stand-empty", text: query || server ? "Nothing matches this search." : "Nothing here right now." }));
      detail.hidden = true;
      marketSelectedKey = "";
    }
    const visible = found.slice(0, merchantMarketLimit);
    if (!visible.some(row => row.group.key === marketSelectedKey)) marketSelectedKey = visible[0]?.group.key || "";
    visible.forEach(({ group, count, sale, deals }) => {
      const offers = group[marketTab === "mine" || marketTab === "bids" ? "bids" : "asks"];
      const offerCount = sale || deals ? 0 : marketBook(offers).length;
      const best = offers[0];
      const have = owned.get(group.key) || 0;
      const hint = sale ? "Have " + formatNumber(count) + " · Best " + marketGold(best.price) + " each" + (sale.count < count ? " · Can sell " + sale.count : "")
        : deals ? deals.map(deal => deal.text).join(" · ") : offerCount + (marketTab === "asks" ? " sell" : " buy") + (offerCount === 1 ? " offer" : " offers") + (have ? " · Have " + have : "");
      const caption = sale ? "total" : deals ? deals[0].profit ? "+" + marketGold(deals[0].profit) + " profit" : deals[0].text : "each";
      const icon = () => gameIcon(gameCatalogItem(group.name)?.skin || group.name, "m-listing-icon", { name: group.name, level: group.level });
      const row = make("button", { type: "button", class: "mk-item mk-choice" }, icon(),
        make("div", { class: "mk-name" }, make("div", { class: "mk-line" },
          make("strong", { text: group.label }), make("span", { class: "mk-chip", text: best.server }),
          sale && group.vendor > 0 && best.price >= group.vendor * 2 ? make("span", { class: "mk-chip is-deal", text: Number((best.price / group.vendor).toFixed(1)) + "× vendor" }) : null),
          make("div", { class: "mk-dim", text: hint + " · Vendor " + marketGold(group.vendor) })),
        make("div", { class: "mk-figure" }, marketPrice(sale ? sale.total : best.price), make("div", { class: deals ? "mk-up" : "mk-dim", text: caption })));
      const select = () => {
        const previous = list.querySelector(".is-active");
        previous?.classList.remove("is-active");
        previous?.setAttribute("aria-pressed", "false");
        marketSelectedKey = group.key;
        row.classList.add("is-active");
        row.setAttribute("aria-pressed", "true");
        const until = marketTrendTimestamp(state.updatedAt) || Date.now(), since = until - 7 * 864e5;
        const limit = marketOutliers(group, marketHistoryIndex().get(group.key)?.SELL || [], since)?.limit;
        const series = marketSeries(group.key, "SELL", since, limit);
        const bid = marketSeries(group.key, "BUY", since);
        const trend = series.some(p => p.price != null) ? { series, color: "#ff5fa8" } : { series: bid, color: "#4cc3ff" };
        detail.replaceChildren(make("div", { class: "mk-detail-head" }, icon(),
          make("div", { class: "mk-name", style: { flex: "1" } }, make("div", { class: "mk-detail-title", text: group.label }),
            make("div", { class: "mk-dim", text: "You own " + formatNumber(have) + " · Best server " + best.server })),
          themedButton("Full History ↗", () => history(group.key))),
          make("div", { class: "mk-order mk-summary" }, make("span", { class: "mk-dim", text: "7d trend" }),
            trend.series.some(p => p.price != null) ? marketChart([trend], since, until, 120, 26, false) : make("span", { class: "mk-dim", text: "No history" }),
            make("strong", { class: deals ? "mk-up" : "mk-gold", text: sale ? marketGold(sale.total) + " est." : deals ? caption : marketGold(best.price) + " each" })));
        for (const side of ["bids", "asks"]) {
          detail.append(make("div", { class: "mk-fact-label", text: side === "bids" ? "Active buyers · Sell to them" : "Active sellers · Buy from them" }),
            marketOffers(panel, group, side, have));
        }
        detail.append(make("div", { class: "mk-foot mk-dim", text: "The Merchant travels to buyers and sellers across servers. Purchases require the same listing and price on arrival." }));
        detail.scrollTop = 0;
      };
      row.addEventListener("click", select);
      list.append(row);
      if (marketSelectedKey === group.key) select();
    });
    if (found.length > merchantMarketLimit) {
      const more = make("button", { type: "button", class: "mk-more", text: "Show " + Math.min(120, found.length - merchantMarketLimit) + " more" });
      more.addEventListener("click", () => { merchantMarketLimit += 120; redraw(); });
      list.append(more);
    }
    content.append(body);
    panel._marketView = marketViewKey();
  }
  /** Formats a compact price-series chart with optional gridlines, shaded area fills, endpoints, and hover tooltip. */
  function marketChart(lines, since, until, width, height, axes, tooltipNode = null) {
    const ns = "http://www.w3.org/2000/svg";
    const node = (tag, attributes, text) => {
      const element = document.createElementNS(ns, tag);
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const svg = node("svg", { viewBox: `0 0 ${width} ${height}`, class: "mk-chart", role: "img", preserveAspectRatio: axes ? "xMidYMid meet" : "none" });
    const prices = lines.flatMap(({ series }) => series.map((point) => point.price)).filter((price) => price !== null && price > 0);
    if (!prices.length) return svg;
    const [left, right, top, bottom] = axes ? [56, 12, 12, 24] : [1, 1, 3, 3];
    let [low, high] = [Math.min(...prices), Math.max(...prices)];
    const log = high / low > 20;
    const scale = log ? Math.log10 : (price) => price;
    [low, high] = [scale(low), scale(high)];
    if (high - low < Math.abs(high) * 0.02) { low -= Math.abs(high) * 0.05 || 1; high += Math.abs(high) * 0.05 || 1; }
    const pad = (high - low) * (axes ? 0.08 : 0.05);
    low -= pad;
    high += pad;
    const plotBottom = height - bottom;
    const plotWidth = width - left - right;
    const plotHeight = plotBottom - top;
    const x = (at) => left + (at - since) / Math.max(1, until - since) * plotWidth;
    const y = (price) => top + (1 - (scale(Math.max(price, 1e-9)) - low) / (high - low)) * plotHeight;
    if (axes) {
      const defs = node("defs", {});
      lines.forEach(({ color }, idx) => {
        const grad = node("linearGradient", { id: `mk-grad-${idx}`, x1: "0", x2: "0", y1: "0", y2: "1" });
        grad.append(node("stop", { offset: "0%", "stop-color": color, "stop-opacity": "0.08" }), node("stop", { offset: "100%", "stop-color": color, "stop-opacity": "0" }));
        defs.append(grad);
      });
      svg.append(defs);
      for (let i = 0; i <= 4; i += 1) {
        const level = low + (high - low) * i / 4;
        const at = top + (1 - i / 4) * plotHeight;
        svg.append(node("line", { x1: left, x2: width - right, y1: at, y2: at, stroke: i === 0 ? "var(--gx-edge)" : "var(--gx-edge)", "stroke-dasharray": i === 0 ? "" : "3 3" }),
          node("text", { x: left - 7, y: at + 3.5, "text-anchor": "end", fill: "#8690b0", "font-size": 10.5, "font-family": "system-ui, sans-serif" }, marketGold(log ? 10 ** level : level)));
      }
      const tickCount = 3;
      for (let i = 0; i <= tickCount; i += 1) {
        const at = since + (until - since) * (i / tickCount);
        const anchor = i === 0 ? "start" : i === tickCount ? "end" : "middle";
        if (i > 0 && i < tickCount) svg.append(node("line", { x1: x(at), x2: x(at), y1: top, y2: plotBottom, stroke: "var(--gx-edge)", "stroke-dasharray": "2 4" }));
        svg.append(node("text", { x: x(at), y: height - 6, "text-anchor": anchor, fill: "#8690b0", "font-size": 10.5, "font-family": "system-ui, sans-serif" }, merchantMarketTrendTime(at)));
      }
    }
    lines.forEach(({ series, color }, idx) => {
      let path = "";
      let area = "";
      let lastEnd = null;
      let lastPrice = null;
      series.forEach((point, i) => {
        const end = Math.min(until, series[i + 1]?.at ?? until);
        if (point.price === null || end < since) return;
        const startX = x(Math.max(point.at, since));
        const endX = x(end);
        const py = y(point.price);
        const joined = i > 0 && series[i - 1].price !== null && path;
        path += `${joined ? "V" + py.toFixed(1) : `M${startX.toFixed(1)} ${py.toFixed(1)}`}H${endX.toFixed(1)}`;
        if (axes) {
          if (!joined) area += `M${startX.toFixed(1)} ${plotBottom.toFixed(1)}V${py.toFixed(1)}`;
          else area += `V${py.toFixed(1)}`;
          area += `H${endX.toFixed(1)}`;
          if (i === series.length - 1 || series[i + 1]?.price === null || end >= until) area += `V${plotBottom.toFixed(1)}Z`;
        }
        lastEnd = endX;
        lastPrice = py;
      });
      if (axes && area) svg.append(node("path", { d: area, fill: `url(#mk-grad-${idx})`, stroke: "none" }));
      if (path) svg.append(node("path", { d: path, fill: "none", stroke: color, "stroke-width": axes ? 2 : 1.5, "stroke-linejoin": "round", "vector-effect": "non-scaling-stroke" }));
      if (axes && lastEnd !== null && lastPrice !== null) svg.append(node("circle", { cx: lastEnd.toFixed(1), cy: lastPrice.toFixed(1), r: 3.5, fill: color, stroke: "var(--gx-bg)", "stroke-width": 1.5 }));
    });
    if (axes && tooltipNode) {
      const hoverLine = node("line", { x1: left, x2: left, y1: top, y2: plotBottom, stroke: "var(--gx-lime)", "stroke-width": 1, "stroke-dasharray": "3 3", opacity: "0" });
      const hoverDots = lines.map(({ color }) => node("circle", { cx: left, cy: top, r: 4, fill: color, stroke: "var(--gx-bg)", "stroke-width": 1.5, opacity: "0" }));
      const priceAt = (series, at) => {
        for (let i = series.length - 1; i >= 0; i -= 1) {
          if (series[i].at <= at) {
            const end = series[i + 1]?.at ?? until;
            return at <= end ? series[i].price : null;
          }
        }
        return null;
      };
      const overlay = node("rect", { x: left, y: top, width: plotWidth, height: plotHeight, fill: "transparent", style: "cursor:crosshair" });
      overlay.addEventListener("mousemove", (event) => {
        const rect = svg.getBoundingClientRect();
        const relX = (event.clientX - rect.left) / Math.max(1, rect.width) * width;
        const clampedX = Math.max(left, Math.min(width - right, relX));
        const at = since + (clampedX - left) / Math.max(1, plotWidth) * (until - since);
        hoverLine.setAttribute("x1", clampedX.toFixed(1));
        hoverLine.setAttribute("x2", clampedX.toFixed(1));
        hoverLine.setAttribute("opacity", "0.85");
        const rows = [];
        lines.forEach(({ series, color, label }, idx) => {
          const val = priceAt(series, at);
          if (val !== null && val > 0) {
            hoverDots[idx].setAttribute("cx", clampedX.toFixed(1));
            hoverDots[idx].setAttribute("cy", y(val).toFixed(1));
            hoverDots[idx].setAttribute("opacity", "1");
            rows.push(`<div style="display:flex;justify-content:space-between;gap:10px"><span style="color:${color}">${label}</span><strong>${marketGold(val)}</strong></div>`);
          } else {
            hoverDots[idx].setAttribute("opacity", "0");
          }
        });
        tooltipNode.innerHTML = `<div style="color:var(--gx-dim);margin-bottom:2px">${merchantMarketTrendTime(at)}</div>` + (rows.length ? rows.join("") : `<div style="color:var(--gx-dim)">No price recorded</div>`);
        tooltipNode.style.display = "block";
        const parentRect = tooltipNode.parentElement.getBoundingClientRect();
        const tipX = event.clientX - parentRect.left + 12;
        tooltipNode.style.left = (tipX + 150 > parentRect.width ? Math.max(8, event.clientX - parentRect.left - 156) : tipX) + "px";
        tooltipNode.style.top = Math.max(8, event.clientY - parentRect.top - 24) + "px";
      });
      overlay.addEventListener("mouseleave", () => {
        hoverLine.setAttribute("opacity", "0");
        hoverDots.forEach((dot) => dot.setAttribute("opacity", "0"));
        tooltipNode.style.display = "none";
      });
      svg.append(hoverLine, ...hoverDots, overlay);
    }
    return svg;
  }
  function renderMerchantMarketTrendsWindow(content, panel) {
    const state = isObject(merchantMarketState) ? merchantMarketState : {};
    const view = marketTrendView;
    const redraw = () => marketRedraw(content, () => renderMerchantMarketTrendsWindow(content, panel));
    const live = marketGroups(state);
    const owned = marketOwned();
    const index = marketHistoryIndex();
    const until = marketTrendTimestamp(state.updatedAt) || Date.now();
    let started = until;
    for (const sides of index.values()) {
      for (const side of [sides.SELL, sides.BUY]) for (const span of side) started = Math.min(started, span.from);
    }
    const since = Math.max(started, until - MARKET_RANGES.find(([id]) => id === view.range)[2]);
    const query = view.query.trim().toLowerCase();
    const keySet = new Set([...index.keys(), ...live.keys()]);
    const maxLevelFor = (item) => {
      const id = String(item?.id || "").trim();
      const def = window.G?.items?.[id];
      if (item?.upgrade || def?.upgrade) return 10;
      if (item?.compound || def?.compound) return 5;
      return 0;
    };
    (Array.isArray(trioGameData.items) ? trioGameData.items : []).forEach((item) => {
      const id = String(item?.id || "").trim();
      if (!id) return;
      const maxLvl = maxLevelFor(item);
      for (let lvl = 0; lvl <= maxLvl; lvl += 1) {
        const key = id + "|" + lvl + "|";
        if (!keySet.has(key)) keySet.add(key);
      }
    });
    const items = Array.from(keySet).map((key) => {
      const [name, level, p] = key.split("|");
      const group = live.get(key) || { key, name, level: Number(level), p, label: marketLabel({ name, level, p }), vendor: marketVendor({ name, level }), asks: [], bids: [] };
      const hasHistory = index.has(key);
      const isLive = group.asks.length > 0 || group.bids.length > 0;
      const catalog = gameCatalogItem(name);
      return { key, group, catalog, baseLabel: merchantLootItemLabel(name), have: owned.get(key) || 0, hasHistory, isLive };
    }).filter(({ group, have, hasHistory, isLive, catalog }) => {
      if (view.filter === "live" && !isLive) return false;
      if (view.filter === "history" && !hasHistory) return false;
      if (view.filter === "mine" && !have) return false;
      if (!query) return true;
      return [group.label, group.name, catalog?.type, catalog?.slot].some((text) => String(text || "").toLowerCase().includes(query));
    }).map((item) => {
      const hidden = view.hideOutliers && marketOutliers(item.group, index.get(item.key)?.SELL || [], since);
      if (hidden?.slots) item.group = { ...item.group, asks: item.group.asks.filter(offer => offer.price < hidden.limit) };
      const usual = item.hasHistory ? marketUsual(item.key, "SELL", since, hidden?.limit) : { price: null, ms: 0 };
      const ask = item.group.asks[0]?.price;
      return { ...item, usual, hidden, change: ask && usual.price ? ask / usual.price - 1 : null };
    });
    const rank = {
      deal: (item) => (item.change !== null ? item.change : item.isLive ? 1e6 : item.hasHistory ? 2e6 : 3e6),
      rise: (item) => (item.change !== null ? -item.change : item.isLive ? 1e6 : item.hasHistory ? 2e6 : 3e6),
      bid: (item) => -(item.group.bids[0]?.price || -1),
      offers: (item) => -(item.group.asks.length + item.group.bids.length),
      vendor: (item) => -(item.group.vendor || 0),
      name: () => 0,
    }[view.sort] || (() => 0);
    items.sort((a, b) => {
      const [left, right] = [rank(a), rank(b)];
      return (left === right ? 0 : left - right) || a.baseLabel.localeCompare(b.baseLabel) || a.group.level - b.group.level || a.group.p.localeCompare(b.group.p);
    });
    const body = make("div", { class: "m-body mk" });
    const ranges = make("div", { class: "mk-tabs", role: "tablist" });
    MARKET_RANGES.forEach(([id, text]) => {
      const button = make("button", { type: "button", class: view.range === id ? "is-active" : "", text: id === "all" ? "All" : text.replace(" hours", "h").replace(" days", "d") });
      button.title = text;
      button.addEventListener("click", () => { view.range = id; redraw(); });
      ranges.append(button);
    });
    const popupCounts = marketPopupCounts(state);
    const marketBtn = make("button", { type: "button", class: "mk-popup-btn" }, "PLAYER MARKET", popupCounts.total ? make("span", { class: "mk-badge", text: String(popupCounts.total) }) : null);
    marketBtn.title = `Open Player Market popup (${popupCounts.stands} stands · ${popupCounts.mine} sellable · ${popupCounts.bargains} bargains)`;
    marketBtn.addEventListener("click", () => openPlayerMarketModal(panel));
    const headerRow = make("div", { class: "mk-header-row" },
      make("div", { class: "mk-subtitle", text: (index.size ? "Tracking " + new Set((state.playerStands || []).map(marketServer)).size + " active servers since " + merchantMarketTrendTime(started) + " · " : "") + formatNumber(items.length) + " shown of " + formatNumber(keySet.size) + " items" }),
      make("div", { class: "mk-cart-actions" }, marketCartButton(panel), marketBtn));
    const toggle = make("input", { type: "checkbox", checked: view.hideOutliers });
    toggle.addEventListener("change", () => { view.hideOutliers = toggle.checked; redraw(); });
    const bar = make("div", { class: "mk-bar" },
      marketInput("m-market-search", view.query, "Search any item, type, or slot…", (text) => { view.query = text; redraw(); }),
      marketSelect("Show", [["all", "All items"], ["live", "Listed now"], ["history", "Has history"], ["mine", "Things I own"]], view.filter, (next) => { view.filter = next; redraw(); }),
      marketSelect("Sort", [["deal", "Furthest below usual"], ["rise", "Furthest above usual"], ["bid", "Highest bid"], ["offers", "Most offers"], ["vendor", "Vendor value"], ["name", "Name (A–Z)"]], view.sort, (next) => { view.sort = next; redraw(); }),
      make("label", { class: "mk-toggle" }, toggle, "Hide outliers"), ranges);
    body.append(headerRow, bar);
    if (!items.length) {
      body.append(make("div", { class: "m-stand-empty", text: "Nothing matches this filter." }));
      content.append(body);
      return;
    }
    const chosen = items.find((item) => item.key === view.selected) || items[0];
    const lines = ({ key, hidden }) => [
      { series: marketSeries(key, "SELL", since, hidden?.limit), color: "#ff5fa8", label: "Cheapest ask" },
      { series: marketSeries(key, "BUY", since), color: "#4cc3ff", label: "Best buyer" },
    ];
    const changeText = (item) => (item.change === null ? "" : Math.abs(item.change) < 0.005 ? "at usual price" : Math.round(Math.abs(item.change) * 100) + "% " + (item.change < 0 ? "below" : "above") + " usual");
    const icon = (group) => gameIcon(gameCatalogItem(group.name)?.skin || group.name, "m-listing-icon", { name: group.name, level: group.level });
    const listShell = make("div", { class: "mk-list-shell" });
    listShell.append(make("div", { class: "mk-list-head" }, make("span", {}), make("span", { text: "Item" }), make("span", { class: "mk-col-spark", text: "Trend" }), make("span", { text: "Ask / Bid" })));
    const list = make("div", { class: "mk-list" });
    const page = items.slice(0, merchantMarketTrendItemLimit);
    if (!page.includes(chosen)) page.unshift(chosen);
    page.forEach((item) => {
      const noData = !item.hasHistory && !item.isLive;
      const statusText = changeText(item) || (item.group.asks.length ? item.group.asks.length + " listed" : item.group.bids.length ? "buyers only" : item.hasHistory ? "no live listings" : "no market data");
      const statusClass = item.change < -0.005 ? "mk-up" : item.change > 0.005 ? "mk-down" : "mk-dim";
      const spark = item.hasHistory ? marketChart(lines(item), since, until, 74, 24, false) : make("span", { class: "mk-dim", style: { textAlign: "center", fontSize: "10px" }, text: "—" });
      const button = make("button", { type: "button", class: "mk-item" + (item.key === chosen.key ? " is-active" : "") + (noData ? " is-empty" : "") },
        icon(item.group),
        make("div", { class: "mk-name" }, make("strong", { text: item.group.label }), make("div", { class: "mk-line " + statusClass }, statusText, item.hidden ? make("span", { class: "mk-clean", text: "clean", title: "Extreme asking prices excluded" }) : null)),
        spark,
        make("div", { class: "mk-figure" },
          item.group.asks[0] ? marketPrice(item.group.asks[0].price) : make("span", { class: "mk-dim", text: "—" }),
          item.group.bids[0] ? marketPrice(item.group.bids[0].price, "mk-bid") : make("div", { class: "mk-dim", style: { fontSize: "10.5px" }, text: noData ? "no data" : "no bid" })));
      button.addEventListener("click", () => { view.selected = item.key; view.side = item.group.asks.length ? "asks" : "bids"; redraw(); content.querySelector(".mk-detail").scrollTop = 0; });
      list.append(button);
    });
    if (items.length > merchantMarketTrendItemLimit) {
      const more = make("button", { type: "button", class: "mk-more", text: "Show more (" + formatNumber(items.length - merchantMarketTrendItemLimit) + " remaining)" });
      more.addEventListener("click", () => { merchantMarketTrendItemLimit += 80; redraw(); });
      list.append(more);
    }
    listShell.append(list);
    const { group, have, usual, catalog, hasHistory } = chosen;
    const chartLines = lines(chosen);
    const asked = chartLines[0].series.map(point => point.price).filter(price => price !== null);
    if (group.asks.length) asked.push(group.asks[0].price);
    const ask = group.asks[0]?.price, bid = group.bids[0]?.price;
    const labelRange = view.range;
    const chips = make("div", { class: "mk-chips" });
    if (catalog?.type) chips.append(make("span", { class: "mk-chip", text: String(catalog.type).replace(/_/g, " ") }));
    if (catalog?.slot && catalog.slot !== catalog.type) chips.append(make("span", { class: "mk-chip", text: String(catalog.slot).replace(/_/g, " ") }));
    if (Number(catalog?.tier) > 0) chips.append(make("span", { class: "mk-chip", text: "Tier " + catalog.tier }));
    const delta = changeText(chosen);
    if (delta) chips.append(make("span", { class: "mk-chip " + (chosen.change < -0.005 ? "is-deal" : chosen.change > 0.005 ? "is-high" : ""), text: delta }));
    else if (!hasHistory && !chosen.isLive) chips.append(make("span", { class: "mk-chip is-none", text: "No market data yet" }));
    const facts = make("div", { class: "mk-facts" });
    [
      ["Cheapest ask", group.asks[0]?.price, "is-ask"],
      ["Best buyer", group.bids[0]?.price, "is-bid"],
      ["Usual (" + labelRange + ")", usual.price, "is-gold"],
      ["Range low / high", asked.length ? marketGold(Math.min(...asked)) + " – " + marketGold(Math.max(...asked)) : null, ""],
      ["Spread", bid == null ? "No bids" : ask == null ? "No asks" : ask - bid, ""],
      ["Vendor pays", group.vendor, "is-gold"],
    ].forEach(([label, price, tone]) => {
      const val = price === null || price === undefined ? make("span", { class: "mk-fact-val mk-dim", text: "—" })
        : typeof price === "string" ? make("span", { class: "mk-fact-val", text: price })
        : make("span", { class: "mk-fact-val " + tone, title: formatNumber(Math.round(price)) + " gold", text: marketGold(price) });
      facts.append(make("div", { class: "mk-fact" }, make("span", { class: "mk-fact-label", text: label }), val));
    });
    const chartWrap = make("div", { class: "mk-chart-wrap" });
    const tooltip = make("div", { class: "mk-tooltip" });
    const chartTop = make("div", { class: "mk-chart-top" },
      make("span", { text: "Price history (" + labelRange + ")" }),
      make("div", { class: "mk-key" }, make("span", {}, make("i", { style: { background: "#ff5fa8" } }), "Cheapest ask"), make("span", {}, make("i", { style: { background: "#4cc3ff" } }), "Best buyer")));
    if (chartLines.some(line => line.series.some(point => point.price != null))) {
      chartWrap.append(chartTop, marketChart(chartLines, since, until, 640, 210, true, tooltip), tooltip);
    } else {
      chartWrap.append(chartTop, make("div", { class: "mk-chart-empty" },
        make("strong", { text: "No prices in this view" }),
        make("span", { text: hasHistory ? "Try a longer range or show raw listings." : "No stand prices recorded yet." })));
    }
    const sale = marketSale(group, have);
    const levelMax = Math.max(maxLevelFor(catalog), group.level);
    let levelBar = null;
    if (levelMax > 0) {
      levelBar = make("div", { class: "mk-levels" });
      for (let lvl = 0; lvl <= levelMax; lvl += 1) {
        const lvlKey = group.name + "|" + lvl + "|";
        const lvlHasHistory = index.has(lvlKey);
        const lvlLive = live.has(lvlKey) && (live.get(lvlKey).asks.length > 0 || live.get(lvlKey).bids.length > 0);
        const btn = make("button", {
          type: "button",
          class: "mk-lvl" + (lvl === group.level && !group.p ? " is-active" : "") + (lvlLive ? " has-data is-live" : lvlHasHistory ? " has-data" : ""),
          text: "+" + lvl,
          title: lvlLive ? "Live listings available" : lvlHasHistory ? "Has price history" : "No market data yet",
        });
        btn.addEventListener("click", () => {
          view.selected = lvlKey;
          view.query = "";
          if (view.filter === "mine" && !owned.get(lvlKey)) view.filter = "all";
          if (view.filter === "live" && !lvlLive) view.filter = "all";
          if (view.filter === "history" && !lvlHasHistory) view.filter = "all";
          redraw();
        });
        levelBar.append(btn);
      }
    }
    const stands = new Set(group.asks.map(o => o.server + "|" + o.seller)).size;
    const books = { asks: marketBook(group.asks), bids: marketBook(group.bids) };
    const ownedChip = have ? make("span", { class: "mk-chip", text: "You own " + formatNumber(have),
      title: sale.count ? "Buyers pay " + marketGold(sale.total) + " for " + formatNumber(sale.count) : "No buyers above vendor" }) : null;
    const detail = make("section", { class: "mk-detail" },
      make("div", { class: "mk-detail-head" }, icon(group), make("div", { class: "mk-name", style: { flex: "1" } },
        make("div", { class: "mk-line" }, make("div", { class: "mk-detail-title", text: group.label }), chips),
        make("div", { class: "mk-dim", text: stands + (stands === 1 ? " selling stand · " : " selling stands · ") +
          formatNumber(group.asks.reduce((sum, o) => sum + o.quantity, 0)) + " available" })), ownedChip), levelBar);
    if (chosen.hidden) {
      const { slots, past } = chosen.hidden;
      const show = themedButton("Show raw", () => { view.hideOutliers = false; redraw(); });
      detail.append(make("div", { class: "mk-warning" },
        make("span", { text: "Filtered " + (slots ? slots + " outlier slot" + (slots === 1 ? "" : "s") : past + " historical outlier" + (past === 1 ? "" : "s")) +
          " from usual price and chart scale." }), show));
    }
    detail.append(facts, chartWrap);
    const tabs = make("div", { class: "mk-tabs" });
    const orderList = make("div");
    const side = books[view.side].length ? view.side : books.bids.length ? "bids" : "asks";
    const chooseSide = next => {
      for (const button of tabs.children) {
        button.classList.toggle("is-active", button.dataset.side === next);
        button.setAttribute("aria-pressed", String(button.dataset.side === next));
      }
      orderList.replaceChildren(marketOffers(panel, group, next, have, books[next]));
    };
    for (const id of ["asks", "bids"]) {
      const tab = make("button", { type: "button", "data-side": id, text: (id === "asks" ? "Sellers" : "Buyers") + " (" + books[id].length + ")" });
      tab.addEventListener("click", () => { view.side = id; chooseSide(id); });
      tabs.append(tab);
    }
    chooseSide(side);
    detail.append(make("div", { class: "mk-book" }, make("div", { class: "mk-header-row" }, tabs,
      make("span", { class: "mk-dim", text: "Same-price slots grouped per stand" })), orderList));
    body.append(make("div", { class: "mk-split" }, listShell, detail));
    content.append(body);
    panel._marketView = marketViewKey();
  }
  function marketViewKey() {
    return merchantMarketState?.source === "realm" ? [merchantMarketStandsAt, merchantMarketTrendsAt, merchantMarketState.playerStands?.length || 0, ...Array.from(merchantMarketState.nearby?.keys?.() || [])].join("|") : "";
  }
  function renderMerchantMarket(content, panel, options = {}) {
    if (merchantMarketState?.source === "realm") return renderRealmMarket(content, panel, options);
    const state = isObject(merchantMarketState) ? merchantMarketState : {};
    const stands = Array.isArray(state.playerStands) ? state.playerStands : [];
    const body = make("div", { class: options.embedded ? "mk" : "m-body" });
    if (!options.embedded) body.append(make("div", { class: "m-title", text: "Player Market" }));
    body.append(make("div", { class: "m-muted", text: "Player-owned merchant stands currently visible to " + MERCHANT_NAME + " on the same map and server." }));
    const summary = make("div", { class: "m-grid m-grid-two" });
    const listingCount = stands.reduce((total, stand) => total + (Array.isArray(stand.listings) ? stand.listings.length : 0), 0);
    summary.append(merchantMetric("SERVER", [state.server?.region, state.server?.id].filter(Boolean).join(" ") || "—"), merchantMetric("MAP", state.map || "—"), merchantMetric("PLAYER STANDS", stands.length, "Visible: " + formatNumber(state.visibleStandCount)), merchantMetric("LISTINGS", listingCount)); body.append(summary);
    if (!options.embedded) {
      const trendsButton = make("button", { class: "m-market-tab", type: "button", text: "MARKET TRENDS ↗" });
      trendsButton.title = "Open market trends in a separate window";
      trendsButton.addEventListener("click", () => openDashboard("merchant-market-trends"));
      body.append(make("div", { class: "m-market-tabs" }, trendsButton));
    }
    if (!stands.length) body.append(make("div", { class: "m-stand-empty", text: state.live === false ? "The merchant runtime is not connected." : "No player merchant stands with visible listings are currently in range / loaded on this map." }));
    stands.forEach((stand) => {
      const sectionNode = make("section", { class: "m-section" }, make("div", { class: "m-title", text: safeText(stand.name || "Player stand") + (stand.level ? " · LV " + stand.level : "") }), make("div", { class: "m-muted", text: [stand.map, stand.x + ", " + stand.y].filter(Boolean).join(" · ") }));
       const grid = make("div", { class: "m-listing-grid" }); (Array.isArray(stand.listings) ? stand.listings : []).forEach((item) => {
         const card = renderListingCard(item, stand.name, "Player stand");
         const buy = themedButton("BUY", () => {
           const quantity = Math.floor(Number(window.prompt("Quantity to buy", "1")) || 0);
           if (quantity <= 0) return;
           sendMerchantAction(panel, "market", { operation: "buy", owner: stand.name, ownerId: item.ownerId || stand.id || null, tradeSlot: item.slot, rid: item.rid, quantity });
         }, "primary");
         card.append(buy); grid.append(card);
       }); sectionNode.append(grid); body.append(sectionNode);
    });
    body.append(sourceNote(MERCHANT_MARKET_ENDPOINT, "Live player entities and trade slots from the game runtime"));
    content.append(body);
  }
  async function showGearTierItemDetails(item, color, panel) {
    const itemId = String(item?.name || "");
    if (!itemId) return;
    const existing = document.querySelector(".gear-tier-item-modal");
    if (existing) existing.remove();
    const modal = make("div", { class: "pi-catalog-modal gear-tier-item-modal", role: "dialog", "aria-modal": "true", "aria-label": "Item details" });
    Object.assign(modal.style, { position: "fixed", inset: "0", zIndex: "2147483647", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px", background: "rgba(3,4,12,.84)" });
    modal.append(make("style", { text: `
      .gear-tier-item-modal .pi-catalog-modal-head{display:flex;align-items:flex-start;gap:9px;border-bottom:1px solid var(--gx-edge);padding-bottom:8px;margin-bottom:9px}
      .gear-tier-item-modal .pi-catalog-modal-title{flex:1;color:var(--gx-lime);font-size:15px;font-weight:bold;overflow-wrap:anywhere}
      .gear-tier-item-modal .pi-catalog-icon{height:38px;width:38px;object-fit:contain;image-rendering:pixelated}
      .gear-tier-item-modal .pi-catalog-acquisition{margin-top:13px;padding-top:10px;border-top:1px solid var(--gx-edge)}
      .gear-tier-item-modal .pi-catalog-acquisition-title{font-size:12px;font-weight:bold;text-transform:uppercase;letter-spacing:.06em}
      .gear-tier-item-modal .pi-catalog-acquisition-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,100%),1fr));gap:6px;margin-top:7px}
      .gear-tier-item-modal .pi-catalog-source-card{display:grid;grid-template-columns:38px minmax(0,1fr);gap:7px;align-items:start;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:7px;min-width:0}
      .gear-tier-item-modal .pi-catalog-source-card .pi-catalog-icon{height:36px;width:36px}
      .gear-tier-item-modal .pi-catalog-source-name{color:var(--gx-text);font-size:11px;font-weight:bold;overflow-wrap:anywhere}
      .gear-tier-item-modal .pi-catalog-source-meta{color:var(--gx-dim);font-size:9px;line-height:1.4;overflow-wrap:anywhere}
      .gear-tier-item-modal .pi-catalog-explanation{margin-top:9px;padding:8px;background:var(--gx-tint);border-left:3px solid var(--gx-lime);color:var(--gx-text);line-height:1.45;white-space:pre-wrap;overflow-wrap:anywhere}
      .gear-tier-item-modal .pi-catalog-acquisition-note{color:var(--gx-dim);font-size:9px;margin-top:7px;line-height:1.4;overflow-wrap:anywhere}
      .gear-tier-item-modal .pi-catalog-recipe-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(145px,100%),1fr));gap:6px;margin-top:7px}
      .gear-tier-item-modal .pi-catalog-recipe-item{display:flex;align-items:center;gap:7px;background:var(--gx-card);border:1px solid var(--gx-edge);border-radius:6px;padding:5px;min-width:0}
      .gear-tier-item-modal .pi-catalog-recipe-item .pi-catalog-icon{height:30px;width:30px;flex:none}
      .gear-tier-item-modal .pi-catalog-recipe-name{color:var(--gx-text);font-size:10px;overflow-wrap:anywhere}
    ` }));
    const modalCard = make("div", { class: "pi-catalog-modal-card", style: { boxSizing: "border-box", width: "min(1120px, calc(100vw - 32px))", maxHeight: "calc(100vh - 32px)", overflow: "auto", background: "var(--gx-bg)", border: `1px solid ${color}`, borderRadius: "8px", boxShadow: `0 0 28px ${color}44`, padding: "16px", font: '14px var(--gx-font)', color: "var(--gx-text)" } });
    const closeModal = () => modal.remove();
    const close = themedButton("×", closeModal);
    close.className += " pi-catalog-modal-close";
    close.title = "Close item details";
    const itemData = gameCatalogItem(itemId) || {};
    modalCard.append(make("div", { class: "pi-catalog-modal-head", style: { alignItems: "center", borderColor: `${color}66` } }, gameIcon(itemData.skin || itemId, "pi-catalog-icon", { ...itemData, name: itemId }), make("div", { class: "pi-catalog-modal-title", style: { color }, text: itemData.name || itemId }, make("div", { class: "pi-muted", text: `${itemId} · ${itemData.type || "gear"} · Game data v${trioGameData.version ?? "?"}` })), close));
    modalCard.append(make("div", { class: "pi-muted", text: "Loading item levels and progression sources…", "data-gear-tier-loading": "true" }));
    modal.append(modalCard);
    modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
    modal.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });
    document.body.append(modal);
    modal.tabIndex = -1;
    modal.focus();
    try {
      const response = await fetch(`/pi-game-data/items/${encodeURIComponent(itemId)}?class=${encodeURIComponent(gearTiersSelectedClass)}`, { cache: "no-store" });
      const details = await response.json().catch(() => ({}));
      if (!response.ok || !details.ok) throw new Error(details.error || "Item details are unavailable");
      if (!modal.isConnected) return;
      const definition = details.item?.definition || {};
      const formatCatalogChance = (value) => {
        const chance = Number(value);
        if (!Number.isFinite(chance)) return "Odds unavailable";
        if (chance <= 0) return "0%";
        if (chance >= 1) return chance === 1 ? "100% · guaranteed" : "100%+ · rate " + formatNumber(chance);
        const percent = chance * 100;
        const digits = percent >= 10 ? 2 : percent >= 1 ? 3 : percent >= 0.01 ? 4 : 6;
        return percent.toFixed(digits).replace(/\.?0+$/, "") + "% · 1 in " + Math.max(1, Math.round(1 / chance)).toLocaleString();
      };
      const statLabels = { str: "Strength", dex: "Dexterity", int: "Intelligence", vit: "Vitality", for: "Fortitude", armor: "Armor", resistance: "Resistance", pnresistance: "Poison resistance", firesistance: "Fire resistance", fzresistance: "Freeze resistance", phresistance: "Impact resistance", stresistance: "Status resistance", apiercing: "Armor piercing", rpiercing: "Resistance piercing", hp: "HP", mp: "MP", attack: "Attack", range: "Range", frequency: "Attack speed", speed: "Speed", stat: "Stat", luck: "Luck", gold: "Gold", xp: "XP", evasion: "Evasion", miss: "Miss", reflection: "Reflection", crit: "Critical", critdamage: "Critical damage", lifesteal: "Lifesteal", manasteal: "Manasteal", mp_cost: "MP cost", mp_reduction: "MP reduction", output: "Damage output", incdmgamp: "Incoming damage", stun: "Stun", blast: "Blast", explosion: "Explosion", breaks: "Breaks", charisma: "Charisma", cuteness: "Cuteness", awesomeness: "Awesomeness", bling: "Bling", courage: "Courage", mcourage: "Magic courage", pcourage: "Physical courage", attr0: "Effect strength", attr1: "Effect duration" };
      const statKeys = Object.keys(statLabels);
      const gradeNames = ["", "High", "Rare", "Legendary", "Exalted"];
      const levelGrid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(240px,100%),1fr))", justifyItems: "center", gap: "10px", marginTop: "10px" } });
      details.levels.forEach((level) => {
        const levelItem = { ...itemData, name: itemId, level: level.level };
        const suffix = definition.upgrade && level.level === 12 ? " +Z" : definition.upgrade && level.level === 11 ? " +Y" : definition.upgrade && level.level === 10 ? " +X" : definition.compound && level.level === 7 ? " +R" : definition.compound && level.level === 6 ? " +S" : definition.compound && level.level === 5 ? " +V" : level.level ? ` +${level.level}` : "";
        const title = (itemData.name || itemId) + suffix;
        const card = make("div", { style: { boxSizing: "border-box", width: "100%", maxWidth: "260px", minHeight: "150px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", textAlign: "center", lineHeight: "1.5", background: "#050608", border: "5px solid #666", borderRadius: "2px", padding: "12px 10px" } });
        const icon = gameIcon(itemData.skin || itemId, "pi-catalog-icon", levelItem);
        Object.assign(icon.style, { width: "54px", height: "54px", margin: "0 auto 4px", imageRendering: "pixelated" });
        card.append(icon, make("div", { style: { color: "var(--gx-text)", fontSize: "16px", fontWeight: "bold", overflowWrap: "anywhere" }, text: title }));
        if (level.grade) card.append(make("div", { style: { color, fontSize: "14px" }, text: `Grade: ${gradeNames[level.grade] || "Grade " + level.grade}` }));
        const properties = statKeys.filter((key) => Number(level.properties?.[key]) !== 0);
        if (properties.length) {
          const grid = make("div", { style: { display: "grid", gridTemplateColumns: "1fr auto", width: "100%", columnGap: "8px", rowGap: "2px", fontSize: "12px", textAlign: "left", marginTop: "8px" } });
          properties.forEach((key) => {
            let value = Number(level.properties[key]);
            if (key === "frequency") value = (1 + value) * 100;
            const percent = ["gold", "luck", "xp", "evasion", "miss", "reflection", "crit", "critdamage", "lifesteal", "manasteal", "frequency", "speed", "mp_reduction", "output", "incdmgamp", "stun", "blast", "explosion", "breaks"].includes(key);
            const signed = ["gold", "luck", "xp", "range", "speed"].includes(key) && value > 0 ? "+" : "";
            grid.append(make("span", { style: { color: "#9da2b8" }, text: statLabels[key] }), make("span", { style: { color: "#e9ecf8", textAlign: "right" }, text: `${signed}${formatNumber(value)}${percent ? "%" : ""}` }));
          });
          card.append(grid);
        }
        card.append(make("div", { style: { marginTop: "6px", color: "#eee", fontSize: "12px" }, text: definition.compound ? "[i]: Compoundable" : definition.upgrade ? "[i]: Upgradeable" : "" }));
        card.append(make("div", { style: { marginTop: "auto", paddingTop: "8px", color: "#ffd23f", fontSize: "14px", fontWeight: "bold" }, text: `${formatNumber(level.value)} GOLD` }));
        levelGrid.append(card);
      });
      if (definition.explanation) modalCard.append(make("div", { class: "pi-catalog-explanation", text: definition.explanation }));
      const sections = [];
      const section = (title, values, renderRow, emptyText) => {
        if (!values.length) return;
        const rows = make("div", { class: "pi-catalog-acquisition-grid" });
        values.forEach((value) => rows.append(renderRow(value)));
        sections.push(make("section", { class: "pi-catalog-acquisition" }, make("div", { class: "pi-catalog-acquisition-title", style: { color }, text: title }), rows));
      };
      const sources = details.sources || [];
      const acquisitionKinds = new Set(["monster", "map", "gather"]);
      const acquisition = sources.filter((source) => acquisitionKinds.has(source.kind));
      section("Drops and gathering", acquisition, (source) => {
        let name = source.kind === "monster" ? source.monsterName : source.kind === "map" ? source.mapName : source.skill;
        let meta = source.kind === "monster" ? (source.chance === false ? "Available from its loot table" : `Drop chance ${formatCatalogChance(source.chance)}`) + ((source.monsterMaps || []).length ? " · " + source.monsterMaps.map((location) => location.mapName).join(", ") : "") : source.kind === "map" ? "Map drop" : `${source.skill} · ${source.mapName || source.map}`;
        return make("div", { class: "pi-catalog-source-card" }, source.kind === "monster" ? gameIcon(source.monster, "pi-catalog-icon") : make("div", { class: "pi-catalog-icon", text: source.kind === "gather" ? "⛏" : "⌖" }), make("div", {}, make("div", { class: "pi-catalog-source-name", text: name || "Unknown source" }), make("div", { class: "pi-catalog-source-meta", text: meta })));
      }, "No drop or gathering source is listed.");
      section("Shops, exchanges, and tokens", sources.filter((source) => ["shop", "exchange", "token", "hunt"].includes(source.kind)), (source) => {
        const detailsText = source.kind === "shop" ? `${formatNumber(source.price || 0)} ${source.currency || "gold"}` : source.kind === "exchange" ? `${formatNumber(source.quantity || 1)} × ${source.itemName || source.name}${source.level ? " +" + source.level : ""} · exchange${source.random ? " (random reward)" : ""}` : source.kind === "token" ? `${formatNumber(source.quantity || 1)} × ${source.tokenName || source.token}` : "Monster Hunter";
        const locationText = (source.locations || []).map((location) => location.mapName).filter(Boolean).join(", ");
        const icon = source.npcSkin ? gameIcon(source.npcSkin, "pi-catalog-icon") : source.kind === "token" ? gameIcon(source.token, "pi-catalog-icon", { name: source.token }) : make("div", { class: "pi-catalog-icon", text: source.kind === "shop" ? "$" : "⇄" });
        return make("div", { class: "pi-catalog-source-card" }, icon, make("div", {}, make("div", { class: "pi-catalog-source-name", text: source.npcName || source.npc || source.kind }), make("div", { class: "pi-catalog-source-meta", text: detailsText + (locationText ? " · " + locationText : "") })));
      }, "No shop, exchange, token, or hunt source is listed.");
      section("Crafting", sources.filter((source) => source.kind === "craft"), (source) => {
        const recipeParts = (source.inputs || []).map((input) => make("div", { class: "pi-catalog-recipe-item" }, gameIcon(gameCatalogItem(input.name)?.skin || input.name, "pi-catalog-icon", { name: input.name, level: input.level }), make("div", { class: "pi-catalog-recipe-name", text: `${formatNumber(input.quantity)} × ${input.itemName}${input.level ? " +" + input.level : ""}` })));
        return make("div", { class: "pi-catalog-source-card", style: { gridTemplateColumns: "38px minmax(0,1fr)" } }, source.npcSkin ? gameIcon(source.npcSkin, "pi-catalog-icon") : make("div", { class: "pi-catalog-icon", text: "⚒" }), make("div", {}, make("div", { class: "pi-catalog-source-name", text: source.npcName || source.npc || "Craft" }), make("div", { class: "pi-catalog-source-meta", text: `${source.recipeName || source.recipe} · ${formatNumber(source.fee || 0)} gold` }), make("div", { class: "pi-catalog-recipe-grid" }, recipeParts.length ? recipeParts : make("div", { class: "pi-catalog-source-meta", text: "Recipe inputs not listed" }))));
      }, "No crafting recipe is listed.");
      if (details.progression?.method) {
        const renderProgressionNpc = (npc) => make("div", { class: "pi-catalog-source-card" }, gameIcon(npc.skin, "pi-catalog-icon"), make("div", {}, make("div", { class: "pi-catalog-source-name", text: npc.name }), make("div", { class: "pi-catalog-source-meta", text: npc.id === "scrolls" ? (details.progression.method === "compound" ? "Compound scrolls" : "Upgrade scrolls") : details.progression.method === "compound" ? "Combine three matching items and a compound scroll" : "Upgrade one item with a matching scroll" })));
        section(details.progression.method === "compound" ? "Combine 3 at" : "Upgrade at", [details.progression.upgradeNpc].filter(Boolean), renderProgressionNpc, "Progression NPC data is unavailable.");
        section("Buy scrolls from", [details.progression.scrollShop].filter(Boolean), renderProgressionNpc, "Scroll seller data is unavailable.");
      }
      section("Used for crafting", details.uses || [], (use) => make("div", { class: "pi-catalog-source-card" }, gameIcon(gameCatalogItem(use.output)?.skin || use.output, "pi-catalog-icon", { name: use.output }), make("div", {}, make("div", { class: "pi-catalog-source-name", text: use.outputName || use.output }), make("div", { class: "pi-catalog-source-meta", text: `${formatNumber(use.cost || 0)} gold · recipe ${use.recipe}` }))), "This item is not listed as an ingredient in another recipe.");
      const loading = modalCard.querySelector("[data-gear-tier-loading]");
      if (loading) loading.remove();
      modalCard.append(make("div", { class: "pi-catalog-acquisition-title", style: { color, marginTop: "8px" }, text: "Item levels" }), levelGrid, ...sections, make("div", { class: "pi-catalog-acquisition-note", text: `Item details and sources from cached Adventure Land game data v${details.version}.` }));
    } catch (error) {
      const loading = modalCard.querySelector("[data-gear-tier-loading]");
      if (loading) loading.textContent = error.message || "Item details are unavailable.";
    }
  }
  /** Groups each of the 16 Gear Tiers slots into a filter category. */
  function gearTierSlotGroup(index) {
    if (index === 4 || index === 6) return "weapons";
    if ([1, 5, 7, 9, 13, 14].includes(index)) return "armor";
    if ([0, 2, 3, 8, 10, 12].includes(index)) return "accessories";
    return "special";
  }

  /** Collects live equipped item levels for a class and fallback team members. */
  function gearTierEquippedMap(className) {
    const classBest = new Map();
    const teamBest = new Map();
    [...activeTrioTeam(), { name: MERCHANT_NAME, ctype: "merchant" }].forEach((member) => {
      const state = characterStateFor(member.name);
      const gear = state?.equipment?.slots || state?.equipment || {};
      const ctype = state?.ctype || member.ctype || member.role;
      Object.entries(gear).forEach(([slot, item]) => {
        if (!item?.name || /^trade/.test(slot)) return;
        const level = Number(item.level) || 0;
        const prevTeam = teamBest.get(item.name);
        if (prevTeam === undefined || level > prevTeam) teamBest.set(item.name, level);
        if (ctype === className) {
          const prevClass = classBest.get(item.name);
          if (prevClass === undefined || level > prevClass) classBest.set(item.name, level);
        }
      });
    });
    return { classBest, teamBest };
  }

  /** Formats up to two key base stats from a catalog item definition. */
  function gearTierStatPreview(itemData) {
    if (!itemData) return "";
    const def = isObject(itemData.definition) ? itemData.definition : itemData;
    const keys = [["attack", "ATK"], ["armor", "ARM"], ["resistance", "RES"], ["str", "STR"], ["dex", "DEX"], ["int", "INT"], ["hp", "HP"], ["speed", "SPD"], ["crit", "CRIT"], ["luck", "LUCK"], ["gold", "GOLD"]];
    const parts = [];
    for (const [key, label] of keys) {
      const val = Number(def[key]);
      if (Number.isFinite(val) && val !== 0) {
        parts.push(`${label} ${formatNumber(val)}`);
        if (parts.length >= 2) break;
      }
    }
    return parts.join(" · ");
  }

  /** One bar for each travel set; the chosen one is lit. */
  function gearTierSpeeds(guide, tierIndex, color) {
    const grid = make("div", { class: "gt-scores" });
    ["Low", "Medium", "High"].forEach((label, index) => {
      grid.append(make("span", { text: label }), make("div", { class: "gt-score-bar" }, make("div", { style: { width: `${Math.round(guide.gains[index] / 0.65)}%`, height: "100%", background: index === tierIndex ? color : "var(--gx-dim)" } })), make("strong", { text: "+" + guide.gains[index], style: { fontVariantNumeric: "tabular-nums" } }));
    });
    return grid;
  }

  /** Renders the upgraded Gear Tiers dashboard with live ownership, progress, and slot filters. */
  function renderGearTiers(content, panel) {
    const className = SPEED_TIER_GUIDE[gearTiersSelectedClass] ? gearTiersSelectedClass : "warrior";
    const travel = gearTiersRole === "speed" || !GEAR_TIER_GUIDE[className];
    const guide = (travel ? SPEED_TIER_GUIDE : GEAR_TIER_GUIDE)[className];
    const tierNames = travel ? ["Low", "Medium", "High"] : ["Early", "Mid", "Endgame"];
    const color = GEAR_TIER_CLASS_COLORS[className];
    const tierIndex = Math.max(0, Math.min(2, gearTiersSelectedTier - 1));
    const sets = guide.tiers[tierIndex];
    const aoe = gearTiersRole === "aoe" && !travel, own = sets.length > 1, extra = AOE_TIER_EXTRAS[className]?.[tierIndex];
    const targets = (aoe && !own && extra || sets[aoe && own ? 1 : 0]).split(" ").map(gearTierItem);
    const notes = [guide.note, aoe && !own && (extra ? "The guide has no AOE set for this tier. This one is our own suggestion." : className === "priest" ? "Priests have no AOE attack: the same set as for one target." : "The set for one target is the AOE set too." + (className === "rogue" ? " Fan of Knives needs the Knife Belt and level 65." : ""))].filter(Boolean);
    const { classBest, teamBest } = gearTierEquippedMap(className);
    const title = panel.querySelector(".pi-title");
    panel.style.borderColor = color;
    panel.style.borderRadius = "9px";
    panel.style.boxShadow = `0 0 28px ${color}33,inset 0 0 24px rgba(255,255,255,.02)`;
    const head = panel.querySelector(".pi-head");
    if (head) { head.style.padding = "8px 12px"; head.style.background = `linear-gradient(135deg,${color}22,var(--gx-bg) 55%,var(--gx-bg))`; }
    if (title) Object.assign(title.style, { color: "#F5F6FF", fontSize: "13px", letterSpacing: "1px" });
    const close = panel.querySelector(".pi-head button:last-child");
    if (close) Object.assign(close.style, { background: "transparent", color: "#9A9EB4", border: "0", fontSize: "18px", padding: "0 2px" });
    const refresh = panel.querySelector(".pi-refresh-control");
    if (refresh) refresh.style.display = "none";
    const status = panel.querySelector(".pi-status");
    if (status) status.style.display = "none";
    const contentBox = panel.querySelector(".pi-content");
    if (contentBox) { contentBox.style.height = "calc(100% - 42px)"; contentBox.style.padding = "0"; contentBox.style.overflow = "auto"; }

    const toolbar = make("div", { class: "gt-toolbar" });
    const classRow = make("div", { class: "gt-row" }, make("span", { class: "gt-label", text: "Class" }));
    GEAR_TIER_CLASSES.forEach((name) => {
      const active = name === className;
      const classColor = GEAR_TIER_CLASS_COLORS[name];
      const button = make("button", { type: "button", class: "gt-pill", text: GEAR_TIER_CLASS_LABELS[name], style: active ? { borderColor: classColor, background: `${classColor}26`, color: classColor } : {} });
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", () => { gearTiersSelectedClass = name; renderActive(panel); });
      classRow.append(button);
    });

    const tierRow = make("div", { class: "gt-row" }, make("span", { class: "gt-label", text: "Tier" }));
    tierNames.map((label, index) => [label, index + 1]).forEach(([label, tier]) => {
      const active = tier === gearTiersSelectedTier;
      const button = make("button", { type: "button", class: "gt-pill", text: label, style: active ? { borderColor: color, background: `${color}26`, color } : {} });
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", () => { gearTiersSelectedTier = tier; renderActive(panel); });
      tierRow.append(button);
    });
    const roles = [...(GEAR_TIER_GUIDE[className] ? [["single", "Single Target"]] : []), ...(GEAR_TIER_GUIDE[className] ? [["aoe", "AOE"]] : []), ["speed", "Travel Speed"]];
    const roleNow = travel ? "speed" : aoe ? "aoe" : "single";
    tierRow.append(make("span", { class: "gt-label", text: "Role", style: { marginLeft: "8px" } }));
    roles.forEach(([key, label]) => {
      const active = key === roleNow;
      const button = make("button", { type: "button", class: "gt-pill", text: label, style: active ? { borderColor: color, background: `${color}26`, color } : {} });
      button.setAttribute("aria-pressed", String(active));
      button.addEventListener("click", () => { gearTiersRole = key; renderActive(panel); });
      tierRow.append(button);
    });

    const slotRow = make("div", { class: "gt-row" }, make("span", { class: "gt-label", text: "Slots" }));
    [["all", "All Slots"], ["weapons", "Weapons"], ["armor", "Armor"], ["accessories", "Accessories"], ["special", "Orb & Elixir"]].forEach(([key, label]) => {
      const active = gearTiersSlotFilter === key;
      const button = make("button", { type: "button", class: "gt-pill", text: label, style: active ? { borderColor: "var(--gx-lime)", background: "rgba(212,248,74,.16)", color: "var(--gx-lime)" } : {} });
      button.addEventListener("click", () => { gearTiersSlotFilter = key; renderActive(panel); });
      slotRow.append(button);
    });
    const missInput = make("input", { type: "checkbox", checked: gearTiersMissingOnly });
    missInput.addEventListener("change", () => { gearTiersMissingOnly = missInput.checked; renderActive(panel); });
    slotRow.append(make("label", { class: "gt-toggle" }, missInput, "Missing only"));
    toolbar.append(classRow, tierRow, slotRow);

    const evaluated = targets.map((item, index) => {
      if (!item) return { item: null, index, state: "empty" };
      const eqLevel = classBest.has(item.name) ? classBest.get(item.name) : teamBest.get(item.name);
      const bankCount = merchantLootBankCount(item.name);
      const targetLevel = item.level === undefined ? 0 : item.level;
      if (eqLevel !== undefined) {
        return { item, index, eqLevel, bankCount, state: eqLevel >= targetLevel ? "ready" : "low" };
      }
      if (bankCount > 0) return { item, index, bankCount, state: "bank" };
      return { item, index, bankCount: 0, state: "miss" };
    });

    const totalSlots = evaluated.filter((entry) => entry.item).length;
    const readyCount = evaluated.filter((entry) => entry.state === "ready").length;
    const lowCount = evaluated.filter((entry) => entry.state === "low").length;
    const bankOnlyCount = evaluated.filter((entry) => entry.state === "bank").length;
    const missCount = evaluated.filter((entry) => entry.state === "miss").length;
    const pct = totalSlots ? Math.round(((readyCount + lowCount * 0.5) / totalSlots) * 100) : 0;

    const body = make("div", { class: "gt-body" });
    const summary = make("div", { class: "gt-summary" },
      make("div", { class: "gt-progress-wrap" },
        make("div", { class: "gt-progress-head" },
          make("strong", { text: `${GEAR_TIER_CLASS_LABELS[className]} · ${tierNames[tierIndex]}${aoe ? " (AOE)" : travel ? ` travel set, +${guide.gains[tierIndex]} speed` : ""}`, style: { color } }),
          make("span", { text: `${readyCount} / ${totalSlots} at target (${pct}%)`, style: { color: "var(--gx-dim)", fontVariantNumeric: "tabular-nums" } }),
        ),
        make("div", { class: "gt-progress-bar" }, make("div", { class: "gt-progress-fill", style: { width: `${pct}%`, background: color } })),
      ),
      make("div", { class: "gt-counts" },
        make("span", { class: "gt-count-chip is-eq", text: `Equipped ${readyCount + lowCount}` }),
        make("span", { class: "gt-count-chip is-bank", text: `In Bank ${bankOnlyCount}` }),
        make("span", { class: "gt-count-chip is-miss", text: `Missing ${missCount}` }),
      ),
    );
    body.append(summary);
    if (notes.length) body.append(make("div", { class: "gt-note", style: { borderLeftColor: color }, text: notes.join(" ") }));

    const visible = evaluated.filter((entry) => {
      if (travel && !entry.item) return false;
      if (gearTiersSlotFilter !== "all" && gearTierSlotGroup(entry.index) !== gearTiersSlotFilter) return false;
      if (gearTiersMissingOnly && entry.state !== "miss" && entry.state !== "low") return false;
      return true;
    });

    const grid = make("div", { class: "gt-grid" });
    visible.forEach(({ item, index, eqLevel, bankCount, state }) => {
      const slotName = GEAR_TIER_SLOT_NAMES[index] || "Slot";
      if (!item) {
        grid.append(make("div", { text: `${slotName}: empty`, style: { display: "flex", alignItems: "center", justifyContent: "center", border: "1px dashed var(--gx-edge)", borderRadius: "7px", color: "#555B74", fontSize: "9.5px", textTransform: "uppercase", minHeight: "100px" } }));
        return;
      }
      const itemData = gameCatalogItem(item.name);
      const card = make("button", { type: "button", class: "gt-card", title: "Click to view all upgrade levels and drop sources", style: { borderTopColor: state === "ready" ? "#34d399" : color } });
      card.addEventListener("click", () => { void showGearTierItemDetails(item, color, panel); });
      const badgeText = state === "ready" ? `✓ +${eqLevel}` : state === "low" ? `▲ +${eqLevel}` : state === "bank" ? `BANK ×${bankCount}` : "MISS";
      const badgeClass = `gt-status is-${state}`;
      card.append(
        make("div", { class: "gt-card-top" }, make("span", { class: "gt-slot", text: slotName }), make("span", { class: badgeClass, text: badgeText })),
      );
      const icon = gameIcon(itemData?.skin || item.name, "pi-catalog-icon", { ...(itemData || {}), name: item.name, level: item.level });
      Object.assign(icon.style, { width: "42px", height: "44px", margin: "0 auto", overflow: "visible" });
      const statLine = gearTierStatPreview(itemData);
      card.append(
        icon,
        make("div", { class: "gt-name", text: itemData?.name || item.name || "Unknown item" }),
        statLine ? make("div", { class: "gt-stat", text: statLine }) : null,
        make("div", { class: "gt-foot" },
          make("span", { class: "gt-lvl", text: item.level === undefined ? "BASE" : `Target +${item.level}`, style: { border: `1px solid ${color}`, color } }),
          make("span", { class: "gt-type", text: itemData?.type || "gear" }),
        ),
      );
      grid.append(card);
    });
    if (!visible.length) {
      grid.append(make("div", { class: "pi-muted", style: { gridColumn: "1 / -1", padding: "18px", textAlign: "center" }, text: "All slots in this filter are already equipped at target level." }));
    }

    const swapsGrid = make("div", { class: "gt-swaps" });
    guide.swaps.split(" ").filter(Boolean).forEach((name) => {
      const itemData = gameCatalogItem(name);
      const owned = classBest.has(name) || teamBest.has(name);
      const inBank = merchantLootBankCount(name) > 0;
      const card = make("button", { type: "button", class: "gt-swap", title: `${itemData?.name || name} · click for details` });
      card.addEventListener("click", () => { void showGearTierItemDetails({ name }, color, panel); });
      if (owned || inBank) {
        card.append(make("span", { class: "gt-swap-dot", style: { background: owned ? "#34d399" : "#60a5fa" }, title: owned ? "Equipped on team" : "In bank" }));
      }
      const icon = gameIcon(itemData?.skin || name, "pi-catalog-icon", { ...(itemData || {}), name });
      Object.assign(icon.style, { width: "30px", height: "34px", margin: "0 auto 3px", overflow: "visible" });
      card.append(icon, make("div", { text: itemData?.name || name }));
      swapsGrid.append(card);
    });

    const scoresGrid = make("div", { class: "gt-scores" });
    (guide.scores || []).forEach((score, index) => {
      const barColor = index > 7 ? (score >= 7 ? "#f87171" : "var(--gx-dim)") : color;
      const bar = make("div", { class: "gt-score-bar" }, make("div", { style: { width: `${score * 10}%`, height: "100%", background: barColor } }));
      scoresGrid.append(make("span", { text: GEAR_TIER_SCORES[index] }), bar, make("strong", { text: String(score), style: { fontVariantNumeric: "tabular-nums" } }));
    });

    const bottom = make("div", { class: "gt-bottom" },
      make("div", { class: "gt-panel" }, make("div", { class: "gt-panel-title", style: { color }, text: "Possible Swaps" }), swapsGrid),
      travel ? make("div", { class: "gt-panel" }, make("div", { class: "gt-panel-title", style: { color }, text: "Speed the Set Adds" }), gearTierSpeeds(guide, tierIndex, color),
        make("div", { text: "Compared with nothing in these slots, whatever your level. Only pieces that add speed themselves are listed; the game has none that add a percentage. Sleighbell Charm drops until January 4, Trinket of Faith and Horseman's Pumpkin only at their events.", style: { marginTop: "7px", color: "var(--gx-dim)", fontSize: "10px" } })) :
      make("div", { class: "gt-panel" }, make("div", { class: "gt-panel-title", style: { color }, text: "Class Scores (0–10)" }), scoresGrid,
        make("div", { text: "Last two scores (gear dependency & cost) are better when low.", style: { marginTop: "7px", color: "var(--gx-dim)", fontSize: "10px" } })),
    );

    body.append(grid, bottom);
    content.append(toolbar, body);
  }
  function renderTrioLog(content, panel) {
    const title = panel.querySelector(".pi-title");
    if (title && !panel.querySelector(".is-hub")) title.textContent = "Trio Activity Log";
    const refresh = panel.querySelector(".pi-refresh-control");
    if (refresh) refresh.style.display = "none";
    const status = panel.querySelector(".pi-status");
    if (status) status.style.display = "none";
    const header = panel.querySelector(".pi-head");
    if (header) header.style.background = "linear-gradient(135deg,var(--gx-card),var(--gx-bg))";
    content.style.height = "calc(100% - 40px)";
    content.style.padding = "0";
    const saved = entry(LEADER_NAME + ".TrioBase.activityLog")?.value;
    const entries = Array.isArray(saved) ? saved : Array.isArray(saved?.entries) ? saved.entries : [];
    const category = (key) => TRIO_LOG_CATEGORIES.find((item) => item.key === key) || TRIO_LOG_CATEGORIES[TRIO_LOG_CATEGORIES.length - 1];
    const getVisible = () => {
      const needle = trioLogSearch.trim().toLowerCase();
      return entries.filter((item) => {
        if (trioLogFilter !== "all" && item.category !== trioLogFilter) return false;
        const label = category(item.category).label;
        return !needle || `${item.message || ""} ${item.category || ""} ${label} ${item.level || ""}`.toLowerCase().includes(needle);
      }).reverse();
    };
    const body = make("div", { style: { display: "flex", flexDirection: "column", minHeight: "100%", font: '11px var(--gx-font)' } });
    const toolbar = make("div", { style: { padding: "9px 10px", display: "grid", gridTemplateColumns: "170px minmax(0,1fr) auto", gap: "8px", alignItems: "center", borderBottom: "1px solid var(--gx-edge)" } });
    const filter = make("select", { style: { width: "100%", background: "var(--gx-card)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", padding: "6px", font: '11px var(--gx-font)' } });
    TRIO_LOG_CATEGORIES.forEach((item) => filter.append(make("option", { value: item.key, text: item.label })));
    filter.value = trioLogFilter;
    const count = make("span", { style: { color: "var(--gx-dim)", fontSize: "9px", whiteSpace: "nowrap" } });
    filter.addEventListener("change", () => { trioLogFilter = filter.value || "all"; renderRows(); });
    const search = make("input", { type: "search", value: trioLogSearch, placeholder: "Search activity…", autocomplete: "off", style: { width: "100%", background: "var(--gx-card)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", padding: "6px 8px", font: '11px var(--gx-font)' } });
    search.addEventListener("input", () => { trioLogSearch = search.value || ""; renderRows(); });
    toolbar.append(filter, search, count);
    const list = make("div", { style: { overflowY: "auto", flex: "1", minHeight: "0" } });
    const renderRows = () => {
      const rows = getVisible();
      count.textContent = `${rows.length} of ${entries.length} entries`;
      list.replaceChildren();
      if (!rows.length) { list.append(make("div", { text: entries.length ? "No activity matches this filter." : "No Trio activity has been saved yet.", style: { color: "var(--gx-dim)", textAlign: "center", padding: "50px 20px", fontSize: "11px" } })); return; }
      rows.slice(0, 50).forEach((item) => {
        const tag = category(item.category);
        const color = item.level === "error" ? "#ff8b8b" : item.level === "warning" ? "#f1ce78" : item.level === "success" ? "#bde9c3" : "var(--gx-text)";
        const date = new Date(Number(item.at));
        const row = make("div", { style: { display: "grid", gridTemplateColumns: "66px 92px minmax(0,1fr)", gap: "8px", alignItems: "start", padding: "7px 9px", borderBottom: "1px solid var(--gx-edge)", lineHeight: "1.35" } });
        row.append(make("span", { text: Number.isFinite(date.getTime()) ? date.toLocaleTimeString([], { hour12: false }) : "--:--:--", style: { color: "#71758d" } }), make("span", { text: tag.label, style: { display: "inline-block", border: `1px solid ${tag.color}`, borderRadius: "10px", padding: "1px 6px", textAlign: "center", color: tag.color, fontSize: "9px", textTransform: "uppercase", letterSpacing: ".3px" } }), make("span", { text: item.message || "", style: { color, overflowWrap: "anywhere" } }));
        list.append(row);
      });
    };
    renderRows();
    body.append(toolbar, list);
    content.append(body);
  }
  /** Placeholder class options window for storage/bank characters. */
  function dashboardTitle(id) { return TRIO_PANELS[id]?.[0] || ({ "merchant-dashboard": "Droid Merchant Dashboard", "merchant-stand": "Merchant Stand", "merchant-config": "Merchant V3 Configuration", "merchant-settings": "Merchant V3 Configuration", "merchant-route": "Patrol Route Editor", "merchant-loot": "Merchant V3 Loot Policies", "merchant-ponty": "Merchant V3 Ponty Items", "merchant-upgrade": "Merchant Upgrade & Compound Rules", "merchant-anniversary": "Events", "merchant-deliver": "Merchant Gear Delivery", "merchant-craft": "Leo Crafting", "merchant-log": "Merchant Activity Log", "merchant-server": "Switch Trio Server", "merchant-market": "Player Market", "merchant-market-trends": "Market Trends", "gear-tiers": "Gear Tiers", alts: "Characters", logistics: "Logistics", "drop-calculator": "Drop Calculator", "trio-options": "Session Options", "trio-warrior-options": "Warrior Options", "trio-priest-options": "Priest Options", "trio-ranger-options": "Ranger Options", "trio-rogue-options": "Rogue Options", "trio-mage-options": "Mage Options", "trio-hunt": "Trio Hunt", "trio-hunt-menu": "Hunt Menu", "trio-log": "Trio Activity Log", "trio-hunt-sub": trioHuntSubView === "bosses" ? "Boss List" : trioHuntSubView === "quick" ? "Quick Gear Targets" : (TRIO_GEAR_SLOT_LABELS[trioHuntSubView.slice(5)] || trioHuntSubView.slice(5)) + " Targets", "trio-inventory": "Trio Inventory", "trio-runtime": "Trio Runtime", "trio-stats": "TRIO STATS", "trio-graphs": "TRIO GRAPHS", "script-storage": "Script Storage", mail: "Mail", catalog: "Equipment Catalog", bestiary: "Bestiary", skills: "Class Skills", bank: "Bank", logs: "Activity Log" })[id] || ""; }
  /** Shows another tab of the same window. */
  function switchTab(panel, id) {
    const tab = panel.querySelector(`[data-window-tab="${id}"]`);
    if (tab) tab.click();
    else openDashboard(id);
  }
  const DASHBOARD_TABS = { "trio-xp-planner": ["trio-combat", () => { gxTab["trio-combat"] = "planner"; }], "trio-loot-feed": ["trio-timeline", () => { timelineKind = "loot"; }] };
  function openDashboard(id, targetName = "") {
     if (id === "merchant-dashboard") id = window.localStorage.getItem(MERCHANT_TAB_KEY) || "merchant-loot";
     if (DASHBOARD_TABS[id]) {
       const [parent, choose] = DASHBOARD_TABS[id], open = Array.from(document.querySelectorAll("." + WINDOW_CLASS)).some((panel) => panel.dataset.piDashboardId === parent);
       choose();
       const panel = openDashboard(parent);
       if (open) renderActive(panel);
       return panel;
     }
     const charKey = /^trio-(?:warrior|priest|ranger|rogue|mage)-options$/.test(id) ? String(targetName || "") : "";
     const existing = Array.from(document.querySelectorAll("." + WINDOW_CLASS)).find((panel) => panel.dataset.piDashboardId === id && (!charKey || (panel._targetCharacterName || "") === charKey));
     if (existing) { focusDashboardWindow(existing); if (id === "trio-hunt-sub") { existing.querySelector(".pi-title").textContent = dashboardTitle(id); void loadAndRender(existing); } return existing; }
     activeDashboard = id; if (!Array.from(document.querySelectorAll("." + WINDOW_CLASS)).some((panel) => panel.dataset.piDashboardId !== id && dirtyWindows.has(panel.dataset.piDashboardId))) { settingsDirty = false; dirtyWindows.clear(); } else dirtyWindows.delete(id);
     if (id === "skills") selectedSkillId = null;
     if (id === "merchant-loot") { merchantLootSearch = ""; merchantLootTab = "all"; merchantLootDraft = {}; lootUi.chip = "all"; lootUi.picked.clear(); }
     if (id === "merchant-ponty") { merchantPontySearch = ""; merchantPontyDraft = null; merchantPontyDraftScanAll = false; gxTab["merchant-ponty"] = "items"; merchantPontyShow = "all"; merchantPontyLogFilter = "all"; }
     if (id === "merchant-upgrade") merchantUpgradeDraft = null;
     const panel = makeDashboardWindow(dashboardTitle(id) + (charKey ? " — " + charKey : ""), id, charKey ? id + ":" + charKey : id);
     if (charKey) panel._targetCharacterName = charKey;
     loadAndRender(panel); startRefresh(panel);
     if (id === "trio-inventory") void sendTrioInventoryControl(panel, "syncAll");
     return panel;
   }

  function makeInput(field, value) {
    if (field.type === "weapon") {
      const input = make("select");
      if (field.choices) {
        field.choices.forEach(([id, label]) => input.append(make("option", { value: id, text: label })));
        input.value = value || field.choices[0][0];
        input.dataset.optionKey = field.key;
        input.addEventListener("change", () => { settingsDirty = true; });
        return input;
      }
      const off = field.key.endsWith("Off");
      const types = off ? ["short_sword","sword","fist","mace","shield","misc_offhand"] : ["short_sword","sword","fist","mace","spear","rapier","bow","axe","scythe","basher","great_sword"];
      const choices = new Map([["original", "Original hand"], ["fireblade","Fiery Blade"], ["ololipop","Lolipop Mace"], ["candycanesword","Candy Cane Sword"]]);
      if (off) choices.set("empty","Empty");
      for (const item of trioGameData.items || []) {
        const def = item.definition || {};
        if (types.includes(def.wtype || item.type) && (!def.class || def.class.includes("warrior"))) choices.set(item.id, item.name);
      }
      if (value && !choices.has(value)) choices.set(value, value);
      for (const [id, label] of choices) input.append(make("option", { value: id, text: label }));
      input.value = value || "original";
      input.dataset.optionKey = field.key;
      input.addEventListener("change", () => { settingsDirty = true; });
      return input;
    }
    const input = make("input", { type: field.type === "boolean" ? "checkbox" : "number" }); if (field.type === "boolean") input.checked = Boolean(value); else { input.value = value === undefined || value === null ? "" : String(Math.round(number(value) / (field.factor || 1) * 1000) / 1000); input.min = field.min; input.max = field.max; input.step = field.step; } input.dataset.optionKey = field.key; input.addEventListener("input", () => { settingsDirty = true; }); return input; }
  const sectionTab = {};
  /** Forgets the changes of this window only, or keeps another window's changes marked as they are. */
  function forgetChanges(panel) {
    dirtyWindows.delete(panel.dataset.piDashboardId);
    settingsDirty = dirtyWindows.size > 0;
  }
  /** Shows the sections of a form one at a time, chosen from a list at the left that can be searched and marks what was changed. All of them stay in the form, so saving still covers everything. Returns the line about unsaved changes and the Discard button for the footer. */
  function sectionNav(id, form, sections, panel) {
    const note = make("span", { class: "set-note", role: "status" }), discard = themedButton("Discard", () => { forgetChanges(panel); renderActive(panel); }), search = make("input", { type: "search", class: "set-find", placeholder: "Filter settings...", "aria-label": "Filter settings" });
    const list = make("div", { class: "set-list", role: "tablist" }), nav = make("div", { class: "set-nav" }, search, list), pane = make("div", { class: "set-pane" }), nothing = make("p", { class: "set-none", text: "No setting has that name.", hidden: true });
    const inputs = (node) => Array.from(node.querySelectorAll("input,select,textarea")).filter((input) => !input.closest(".set-table") && !("noSave" in input.dataset)), valueOf = (input) => input.type === "checkbox" ? String(input.checked) : input.value;
    const saved = new Map(), dirty = () => sections.filter(([, node]) => inputs(node).some((input) => saved.has(input) && saved.get(input) !== valueOf(input))).map(([label]) => label);
    const show = (label) => {
      const wanted = search.value.trim().toLowerCase();
      let found = 0;
      if (label) sectionTab[id] = label;
      sections.forEach(([name, node]) => {
        const fields = Array.from(node.querySelectorAll(".pi-field,.m3-field,.m3-check"));
        const hits = fields.filter((field) => { const hit = !wanted || name.toLowerCase().includes(wanted) || field.textContent.toLowerCase().includes(wanted); field.classList.toggle("set-miss", !hit); return hit; }).length;
        node.hidden = wanted ? !hits : name !== sectionTab[id];
        found += hits;
      });
      nothing.hidden = !wanted || found > 0;
      Array.from(list.children).forEach((button) => { const on = !wanted && button.dataset.section === sectionTab[id]; button.classList.toggle("on", on); button.setAttribute("aria-selected", String(on)); });
    };
    const mark = () => {
      const changed = dirty();
      Array.from(list.children).forEach((button) => button.classList.toggle("dirty", changed.includes(button.dataset.section)));
      note.textContent = changed.length ? "Unsaved changes in: " + changed.join(", ") : "";
      discard.hidden = !changed.length;
    };
    sections[0][1].before(make("div", { class: "set-wrap" }, nav, pane));
    sections.forEach(([label, node]) => {
      const button = make("button", { type: "button", role: "tab", text: label, "data-section": label });
      button.addEventListener("click", () => { search.value = ""; show(label); const scroll = form.closest(".pi-content"); if (scroll) scroll.scrollTop = 0; });
      list.append(button);
      node.classList.add("sec-page");
      pane.append(node);
      inputs(node).forEach((input) => saved.set(input, valueOf(input)));
    });
    pane.append(nothing);
    search.addEventListener("input", (event) => { event.stopPropagation(); show(); });
    search.addEventListener("keydown", (event) => { if (event.key === "Enter") event.preventDefault(); });
    form.addEventListener("input", mark);
    form.addEventListener("change", mark);
    form.addEventListener("invalid", (event) => { const page = sections.find(([, node]) => node.contains(event.target)); if (page) { search.value = ""; show(page[0]); } }, true);
    show(sections.some(([label]) => label === sectionTab[id]) ? sectionTab[id] : sections[0][0]);
    mark();
    return [note, discard];
  }
  /** A list of items kept as JSON in the text field, shown as a table that can be edited. What a row has besides its name, level, quantity and price stays. */
  function jsonTable(area, label, one) {
    const table = make("div", { class: "set-table" }), views = make("span", { class: "set-views" });
    const read = () => { try { const rows = JSON.parse(area.value || "[]"); return Array.isArray(rows) && rows.every(isObject) ? rows : null; } catch (_) { return null; } };
    const write = (rows) => { area.value = JSON.stringify(rows, null, 2); area.dispatchEvent(new Event("input", { bubbles: true })); };
    const draw = () => {
      const rows = read() || [];
      const line = (row, index) => {
        const cell = (key, kind, title) => {
          const input = make("input", { type: kind, value: row[key] ?? "", "aria-label": title + ", row " + (index + 1), ...(kind === "number" ? { min: key === "quantity" ? 1 : 0, step: 1 } : { placeholder: "item id" }) });
          input.addEventListener("change", () => {
            if (kind === "number" && input.value === "") delete row[key];
            else row[key] = kind === "number" ? Number(input.value) : input.value.trim();
            write(rows);
          });
          return make("td", {}, input);
        };
        const remove = make("button", { type: "button", class: "set-drop", title: "Remove this row", "aria-label": "Remove row " + (index + 1), text: "✕" });
        remove.addEventListener("click", () => { rows.splice(index, 1); write(rows); draw(); });
        return make("tr", {}, cell("name", "text", "Item"), cell("level", "number", "Level"), cell("quantity", "number", "Quantity"), cell("price", "number", "Price"), make("td", {}, remove));
      };
      const add = make("button", { type: "button", class: "set-add", text: "＋ Add " + one });
      add.addEventListener("click", () => { rows.push({ name: "", level: 0, quantity: 1, price: 0 }); write(rows); draw(); table.querySelector("tbody tr:last-child input")?.focus(); });
      table.replaceChildren(make("table", {}, make("thead", {}, make("tr", {}, ...["Item", "Lv", "Qty", "Price", ""].map((text) => make("th", { text })))), make("tbody", {}, ...(rows.length ? rows.map(line) : [make("tr", {}, make("td", { colspan: 5, class: "set-empty", text: "Nothing here yet." }))]))), add);
    };
    const show = (raw) => {
      if (!raw && !read()) return void area.setCustomValidity("This is not a list of items. Fix the text first."), area.reportValidity();
      area.setCustomValidity("");
      area.hidden = !raw;
      table.hidden = raw;
      if (!raw) draw();
      Array.from(views.children).forEach((button, index) => button.setAttribute("aria-pressed", String(Boolean(index) === raw)));
    };
    ["Table", "Raw JSON"].forEach((text, index) => { const button = make("button", { type: "button", text }); button.addEventListener("click", () => show(Boolean(index))); views.append(button); });
    area.addEventListener("input", () => area.setCustomValidity(""));
    show(!read());
    return make("div", { class: "set-json" }, make("div", { class: "set-json-head" }, make("div", { class: "m3-title", text: label }), views), table, area);
  }
  function renderOptionGroup(group, values) {
    const wrapper = make("section", { class: "pi-form-section" }, make("div", { class: "pi-form-title", text: group.title }));
    const grid = make("div", { class: "pi-form-grid" });
    group.fields.forEach((field) => {
      const input = makeInput(field, values[field.key]);
      if (field.unit && field.type !== "boolean") {
        input.style.width = "88px";
        input.style.justifySelf = "start";
        const control = make("span", { style: { display: "flex", alignItems: "center", gap: "5px" } }, input, make("span", { class: "pi-muted", text: field.unit }));
        grid.append(make("label", { class: "pi-field" }, make("span", { text: field.label }), control));
      } else {
        grid.append(make("label", { class: "pi-field" }, make("span", { text: field.label }), input));
      }
    });
    wrapper.append(grid);
    return wrapper;
  }
  function recentTrioRequest() { const request = entry(planKey())?.value; if (!isObject(request) || request.wolfOwner && request.wolfOwner !== planLeader() || request.type !== "options" || !isObject(request.options)) return null; if (!Number.isFinite(Number(request.requestedAt)) || Date.now() - Number(request.requestedAt) > 10 * 60 * 1000 && request.waiting !== true || request.handledAt && !planIsLive()) return null; return request; }
  function trioValues(state) { const values = Object.assign({}, TRIO_DEFAULTS, isObject(state?.sessionOptions) ? state.sessionOptions : {}); const request = recentTrioRequest(); if (request && Number(request.requestedAt) > Number(state?.updatedAt || 0)) Object.assign(values, request.options); return values; }
  function collectTrioValues(form, groups = TRIO_OPTION_GROUPS) { const values = {}; groups.forEach((group) => group.fields.forEach((field) => { const input = form.querySelector(`[data-option-key="${field.key}"]`); if (!input) return; if (field.type === "weapon") values[field.key] = input.value; else if (field.type === "boolean") values[field.key] = input.checked; else { const displayed = Number(input.value); values[field.key] = (Number.isFinite(displayed) ? Math.max(field.min, Math.min(field.max, displayed)) : Number(field.min)) * (field.factor || 1); if (field.integer) values[field.key] = Math.round(values[field.key]); } })); return values; }
  function trioSharedValues() { const values = trioValues(planState()); TRIO_PER_CLASS_KEYS.concat("classOptions", "characterOptions").forEach((key) => { delete values[key]; }); return values; }
  /** One character's (or class's) own values: a pending request, else the character override, else the class record, else the common default. */
  function trioClassValues(state, ctype, charName = "") {
    const saved = isObject(state?.sessionOptions) ? state.sessionOptions : {}, request = recentTrioRequest();
    const values = {};
    TRIO_PER_CLASS_KEYS.forEach((key) => { values[key] = saved[key] ?? TRIO_CLASS_DEFAULTS[ctype]?.[key] ?? TRIO_DEFAULTS[key]; });
    Object.assign(values, saved.classOptions?.[ctype]);
    const pending = request && Number(request.requestedAt) > Number(state?.updatedAt || 0) ? request.options : {};
    Object.assign(values, pending.classOptions?.[ctype]);
    if (charName) Object.assign(values, pending.characterOptions?.[charName] ?? saved.characterOptions?.[charName]);
    return values;
  }
  /** What a character has of his own, apart from his class. */
  function trioOwnOptions(state, charName) {
    const request = recentTrioRequest(), pending = request && Number(request.requestedAt) > Number(state?.updatedAt || 0) ? request.options : {};
    return { ...(pending.characterOptions?.[charName] ?? state?.sessionOptions?.characterOptions?.[charName]) };
  }
  /** One row for each character of the chosen role and one for the Merchant, with a box for each kind of booster. */
  function boosterPage(state) {
    const roles = teamRoles(), names = huntPlan() === "wolf" ? [roles.wolf] : roles.trio, merchant = merchantSettingsValue(entry(MERCHANT_SETTINGS_KEY) || entrySuffix(".MerchantConfigUI.settings")).booster || {};
    const rows = names.filter(Boolean).map((name) => { const ctype = stateFor(name).ctype || state?.ctype; return { name, ctype, on: trioClassValues(state, ctype, name) }; });
    if (MERCHANT_NAME !== "no-merchant") rows.push({ name: MERCHANT_NAME, ctype: "merchant", on: Object.fromEntries(TRIO_BOOSTERS.map(([key, , item]) => [key, merchant[item] === true])) });
    const page = make("section", { class: "pi-form-section" }, make("div", { class: "pi-form-title", text: "Boosters" }),
      make("div", { class: "pi-muted", text: "Each gives +20% for 30 days, only to the character who carries it. The Merchant takes a missing one from the bank or buys it for about 80M gold. One that you switch off is turned into another that you switch on." }));
    rows.forEach(({ name, ctype, on }) => page.append(make("div", { class: "pi-form-grid booster-row", "data-booster-row": name }, make("div", { class: "booster-who" }, make("b", { text: name }), make("small", { text: className(ctype) || "" })),
      ...TRIO_BOOSTERS.map(([key, label]) => { const input = make("input", { type: "checkbox", "data-booster": key, "aria-label": label + " Booster for " + name }); input.checked = Boolean(on[key]); input.dataset.was = String(input.checked); return make("label", { class: "pi-field" }, make("span", { text: label + " Booster" }), input); }))));
    return page;
  }
  /** The characters whose boxes were changed, each with all three values. */
  function boosterChanges(page) {
    return Object.fromEntries(Array.from(page.querySelectorAll("[data-booster-row]")).map((row) => [row.dataset.boosterRow, Array.from(row.querySelectorAll("[data-booster]"))])
      .filter(([, inputs]) => inputs.some((input) => String(input.checked) !== input.dataset.was)).map(([name, inputs]) => [name, Object.fromEntries(inputs.map((input) => [input.dataset.booster, input.checked]))]));
  }
  async function saveMerchantBoosters(panel, on) {
    const current = entry(MERCHANT_SETTINGS_KEY) || entrySuffix(".MerchantConfigUI.settings"), wrapper = isObject(current?.value) ? clone(current.value) : { version: 1 };
    const settings = { ...merchantSettingsValue(current), booster: Object.fromEntries(TRIO_BOOSTERS.map(([key, , item]) => [item, on[key]])) };
    await writeEntries({ [MERCHANT_SETTINGS_KEY]: { ...wrapper, updatedAt: Date.now(), settings } });
    return sendMerchantSettingsApply(panel, "configuration");
  }
  function trioClassGroups(ctype) {
    return TRIO_PER_CLASS_OPTION_GROUPS.map((group) => ({ ...group, fields: group.fields.filter((field) => (!field.classes || field.classes.includes(ctype)) && (ctype !== "warrior" || field.key !== "autoJoinWarriorServer")) })).filter(group => group.fields.length);
  }
  function mergeTrioOptionValues(form, groups) { return Object.assign(trioSharedValues(), collectTrioValues(form, groups)); }
  function trioSubsetDefaults(groups) { const values = trioSharedValues(); groups.forEach((group) => group.fields.forEach((field) => { if (Object.prototype.hasOwnProperty.call(TRIO_DEFAULTS, field.key)) values[field.key] = TRIO_DEFAULTS[field.key]; })); return values; }
  function trioOptionsMatch(expected, actual) { if (!isObject(expected) || !isObject(actual)) return false; const knownKeys = Object.keys(expected).filter((key) => typeof actual[key] !== "undefined"); return knownKeys.length > 0 && knownKeys.every((key) => { if (isObject(expected[key]) && isObject(actual[key])) return trioOptionsMatch(expected[key], actual[key]); if (typeof expected[key] === "number" || typeof actual[key] === "number") return Math.abs(Number(expected[key]) - Number(actual[key])) < 0.000001; return expected[key] === actual[key]; }); }
  const TRIO_AUTO_TARGET_GOALS = ["exp", "gold", "gear", "upgrade", "tracktrix"];
  function trioHuntModeValue(state) {
    const mode = first(state?.monsterMode, state?.selectedMonster, "auto");
    return mode === "auto" ? "auto_" + (state?.autoTargetGoal || "exp") : mode;
  }
  function appendTrioAutoTargetOptions(select) {
    const group = make("optgroup", { label: "Automatic goals" });
    TRIO_AUTO_TARGET_GOALS.forEach((goal) => group.append(make("option", {
      value: "auto_" + goal,
      text: "Auto - " + goal.charAt(0).toUpperCase() + goal.slice(1),
    })));
    select.append(group);
  }
  function trioHuntModeMatches(mode, state) {
    const autoGoal = { auto_exp: "exp", auto_gold: "gold", auto_gear: "gear", auto_upgrade: "upgrade", auto_tracktrix: "tracktrix" }[mode];
    if (autoGoal) return (!state.monsterMode || state.monsterMode === "auto") && (state.autoTargetGoal || "exp") === autoGoal;
    return !mode || mode === state.monsterMode;
  }
  function trioControlAcknowledgement(request) { const acknowledgement = entry(request.controlKey || planKey())?.value; return isObject(acknowledgement) && acknowledgement.id === request.id && Number(acknowledgement.handledAt) > 0 ? acknowledgement : null; }
  function trioRequestApplied(request) { const acknowledgement = trioControlAcknowledgement(request); if (acknowledgement) return true; if (request.owner && request.owner !== planOwner()) return false; const state = planState(); if (!state || !state.updatedAt || Number(state.updatedAt) < Number(request.requestedAt || 0) - 2000) return false; if (request.type === "options") return trioOptionsMatch(request.options, state.sessionOptions); if (request.type === "hunt") { const expected = request.interruptBossTypes; const actual = state.interruptBossTypes || {}; return trioHuntModeMatches(request.monsterMode, state) && (expected === undefined || (Object.keys(expected).every((key) => !!actual[key] === !!expected[key]) && Object.keys(actual).every((key) => !!expected[key] === !!actual[key]))); } if (request.type === "resetAutoTier") return state.monsterMode === "auto"; return false; }
  function trioMonsterChoices(current) {
    const choices = [];
    const seen = new Set();
    (Array.isArray(trioGameData.monsters) ? trioGameData.monsters : []).forEach((monster) => {
      if (!monster || !monster.type || monster.stationary || monster.immune || monster.special || monster.cooperative ||
          !(Number(monster.hp) > 0) || !(Number(monster.xp) > 0) || Number(monster.respawn) < 0) return;
      seen.add(monster.type);
      choices.push(monster);
    });
    if (current !== "auto" && !seen.has(current)) {
      const selected = (Array.isArray(trioGameData.monsters) ? trioGameData.monsters : []).find((monster) => monster?.type === current);
      if (selected) choices.push(selected);
      else choices.push({ type: current, name: current, hp: 0, attack: 0, xp: 0 });
    }
    choices.sort((a, b) => Number(a.hp) - Number(b.hp) || String(a.name || a.type).localeCompare(String(b.name || b.type)));
    return choices.map((monster, index) => ({ ...monster, tier: index + 1 }));
  }
  function trioMonsterOptionLabel(monster) {
    return "Tier " + monster.tier + " · " + safeText(monster.name || monster.type) +
      " (base HP " + safeText(monster.hp || 0) + ", ATK " + safeText(monster.attack || 0) + ", XP " + safeText(monster.xp || 0) + ")";
  }
  function wait(milliseconds) { return new Promise((resolve) => window.setTimeout(resolve, milliseconds)); }
  async function waitForTrioControl(request) { const deadline = Date.now() + 90000; while (Date.now() < deadline) { try { activeSnapshot = await readSnapshot(); if (trioRequestApplied(request)) return true; } catch (_) { } await wait(750); } return false; }
  async function waitForSharedAction(key, id, timeoutMs = 12000) { const deadline = Date.now() + timeoutMs; while (Date.now() < deadline) { try { activeSnapshot = await readSnapshot(); const record = entry(key)?.value; if (isObject(record) && record.id === id && record.handledAt) return record; } catch (_) { } await wait(700); } return null; }
  async function sendMerchantSettingsApply(dialog, section, action = "apply") {
    const request = { id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), panel: section, action, source: "CaracAL+", requestedAt: Date.now() };
    try {
      await writeEntries({ [MERCHANT_SETTINGS_APPLY_KEY]: request });
      statusNode(dialog, "Saved settings. Waiting for the Merchant to apply them in its active runtime...");
      const acknowledgement = await waitForSharedAction(MERCHANT_SETTINGS_APPLY_KEY, request.id);
      if (!acknowledgement) statusNode(dialog, "Settings are saved in shared storage, but the running Merchant has not acknowledged the apply request.", true);
      else statusNode(dialog, acknowledgement.message || "Merchant settings applied.", !acknowledgement.ok);
      return acknowledgement;
    } catch (error) {
      statusNode(dialog, error.message || "Could not request the Merchant settings apply.", true);
      return null;
    }
  }
  async function sendTrioControl(panel, type, payload) {
    const plan = type === "regroup" ? playingPlan() : huntPlan();
    if (type !== "regroup" && panel?._planOwner && panel._planOwner !== planOwner()) {
      statusNode(panel, "The active fighter or role changed. Reopen this panel or choose the original role before saving.", true);
      return null;
    }
    if (!planIsLive(plan)) return savePlan(panel, type, payload);
    const leader = planLeader(plan), controlKey = planKey(plan), owner = planOwner(plan);
    const request = { ...payload, ...(plan === "wolf" && { wolfOwner: leader }),
      id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), type, requestedAt: Date.now(), source: "CaracAL+" };
    settingsDirty = true;
    try {
      await writeEntries({ [controlKey]: request });
      Object.assign(request, { controlKey, owner });
      statusNode(panel, "Sent " + type + " to " + leader + ". Waiting for confirmation…");
      const acknowledged = await waitForTrioControl(request);
      const result = trioControlAcknowledgement(request);
      if (result?.handlingStatus === "rejected") statusNode(panel, result.handlingMessage || leader + " rejected this request.", true);
      else if (result?.handlingStatus === "queued") statusNode(panel, result.handlingMessage || leader + " queued this change until the current fight ends.");
      else if (acknowledged) statusNode(panel, result?.handlingMessage || leader + " applied the request.");
      else statusNode(panel, "No acknowledgement from " + leader + " within 90 seconds. Check the active role before retrying.", true);
      return request;
    } catch (error) {
      statusNode(panel, error.message || "Could not send combat settings.", true);
      return null;
    } finally { settingsDirty = false; }
  }
  async function sendTrioRuntimeControl(panel, action, name = "") {
    const request = { id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), action, name, source: "CaracAL+", requestedAt: Date.now() };
    try {
      await writeEntries({ [TRIO_RUNTIME_CONTROL_KEY]: request });
      statusNode(panel, action === "restartAll" ? "Sent RESTART ALL to the Merchant runtime..." : "Sent " + action + " for " + name + " to the Merchant runtime...");
      const acknowledgement = await waitForSharedAction(TRIO_RUNTIME_CONTROL_KEY, request.id);
      if (!acknowledgement) statusNode(panel, "The Merchant has not acknowledged this Runtime action. Check that its script is running.", true);
      else statusNode(panel, acknowledgement.message || (acknowledgement.ok ? "Runtime action accepted." : "Runtime action was rejected."), !acknowledgement.ok);
    } catch (error) { statusNode(panel, error.message || "Could not send the Trio Runtime action.", true); }
  }
  /** The bag CaracAL+ itself read from the game client, or what the Merchant asked for when that is newer. */
  function trioInventorySnapshot(name) {
    const asked = entry(name + ".MerchantTrioUI.inventoryResponse")?.value, board = publisherEntry(name, "Dashboard.v2")?.value;
    const own = isObject(board?.inventory) ? { ...board.inventory, updatedAt: board.updatedAt, gold: board.economy?.gold ?? null } : null;
    return isObject(asked) && Array.isArray(asked.items) && !(own && timestamp(own.updatedAt) >= timestamp(asked.updatedAt)) ? asked : own;
  }
  async function sendTrioInventoryControl(panel, action, name = "") {
    activeSnapshot = await readSnapshot();
    const names = action === "syncAll" ? activeTrioTeam().map((member) => member.name) : [name];
    if (names.every((one) => Date.now() - timestamp(trioInventorySnapshot(one)?.updatedAt || 0) < 20000)) {
      renderActive(panel);
      return void statusNode(panel, "CaracAL+ reads the bags from the game every ten seconds.");
    }
    const request = { id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), action, name, source: "CaracAL+", requestedAt: Date.now() };
    try {
      await writeEntries({ [TRIO_INVENTORY_CONTROL_KEY]: request });
      statusNode(panel, action === "syncAll" ? "Requesting inventory snapshots from the active Trio..." : "Requesting a fresh inventory snapshot from " + name + "...");
      const acknowledgement = await waitForSharedAction(TRIO_INVENTORY_CONTROL_KEY, request.id, 9000);
      if (!acknowledgement) { statusNode(panel, "The Merchant has not acknowledged the inventory request. Check that its script is running.", true); return; }
      await wait(800);
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      statusNode(panel, acknowledgement.message || "Inventory sync request accepted by the Merchant.", !acknowledgement.ok);
    } catch (error) { statusNode(panel, error.message || "Could not send the inventory sync request.", true); }
  }
  async function setTrioInventoryScale(panel, delta) {
    const current = entry(TRIO_WINDOW_SCALE_KEY)?.value;
    const saved = isObject(current) ? clone(current) : {};
    const currentScale = Math.max(0.35, Math.min(1.25, Number(saved.inventory) || 0.7));
    saved.inventory = Math.max(0.35, Math.min(1.25, Math.round((currentScale + delta) * 100) / 100));
    try {
      await writeEntries({ [TRIO_WINDOW_SCALE_KEY]: saved });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
    } catch (error) { statusNode(panel, error.message || "Could not save the Trio Inventory size.", true); }
  }
  async function sendTrioJoinWarrior(panel, name) {
    const key = name + ".Trio.joinWarriorServerRequest";
    const request = { id: "CaracAL+:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), source: "CaracAL+", requestedAt: Date.now() };
    try {
      await writeEntries({ [key]: request });
      statusNode(panel, "Sent the join request to " + name + "; waiting for its script to act...");
      const acknowledgement = await waitForSharedAction(key, request.id, 9000);
      if (!acknowledgement) statusNode(panel, name + " has not acknowledged the server request. Keep that character's script running.", true);
      else statusNode(panel, acknowledgement.message || "Server request accepted by " + name + ".", !acknowledgement.ok);
    } catch (error) { statusNode(panel, error.message || "Could not send the leader server request.", true); }
  }
  function renderTrioOptions(content, panel) {
    const warrior = planState(); const values = trioValues(warrior); const form = make("form", { class: "pi-body" });
    form.addEventListener("submit", async (event) => { event.preventDefault(); try { statusNode(panel, "Saving combat options..."); const { [MERCHANT_NAME]: merchant, ...changed } = boosterChanges(boosters), options = mergeTrioOptionValues(form, TRIO_SESSION_OPTION_GROUPS); if (merchant) await saveMerchantBoosters(panel, merchant); if (Object.keys(changed).length) options.characterOptions = Object.fromEntries(Object.entries(changed).map(([name, on]) => [name, { ...trioOwnOptions(warrior, name), ...on }])); await sendTrioControl(panel, "options", { options }); } catch (error) { statusNode(panel, error.message, true); } });
    form.append(planPicker(panel), make("div", { class: "pi-sub", text: "These settings belong to the selected role. Potions, retreat, multi-target attacks, server joining and maintenance are set in each class's own window under Hunt Dashboards. Cave, live events and monster hunts are on the Hunt tab." }));
    const pages = TRIO_SESSION_OPTION_GROUPS.map((group) => [group.tab || group.title, renderOptionGroup(group, values)]);
    const boosters = boosterPage(warrior);
    pages.push(["Boosters", boosters]);
    form.append(...pages.map(([, page]) => page));
    const actions = make("section", { class: "pi-form-section" }, make("div", { class: "pi-form-title", text: "Actions" }));
    const memberSelect = make("select", { "data-join-warrior-member": "" });
    TRIO.filter(member => member.name !== LEADER_NAME).forEach((member) => memberSelect.append(make("option", { value: member.name, text: member.name })));
    memberSelect.dataset.noSave = "";
    memberSelect.selectedIndex = 0;
    const joinRow = make("div", { class: "pi-join-warrior-row" }, make("span", { class: "pi-muted", text: "Character to move" }), memberSelect,
      themedButton("JOIN LEADER SERVER", () => sendTrioJoinWarrior(panel, memberSelect.value), "primary"));
    const actionButtons = make("div", { class: "pi-options-action-buttons" }, themedButton("RESET AUTO TIER", () => sendTrioControl(panel, "resetAutoTier", {}), "normal"), joinRow);
    if (huntPlan() === "wolf" || !planIsLive() || !memberSelect.options.length) joinRow.remove();
    Object.assign(actionButtons.firstChild.style, { background: "#4a3518", color: "#ffd98a", borderColor: "#ccaa22" });
    actions.append(actionButtons, make("div", { class: "pi-muted", text: "Reset Auto Tier clears learned kill results and recalculates from the active fighters' current strength." }));
    form.append(actions);
    const [note, discard] = sectionNav("trio-options", form, [...pages, ["Actions", actions]], panel);
    footer(panel, note, make("span", { class: "pi-menu-status", "data-pi-dashboard-inline-status": "" }), themedButton("Reset Defaults", () => sendTrioControl(panel, "options", { options: trioSubsetDefaults(TRIO_SESSION_OPTION_GROUPS) })), discard, themedButton("Apply & Save", () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })), "primary"));
    content.append(form);
  }
  function renderTrioClassOptions(content, panel, roleLabel, ctype, groups, description) {
    const targetChar = String(panel?._targetCharacterName || "").trim();
    const warrior = planState(); const values = trioValues(warrior); const form = make("form", { class: "pi-body" });
    const classGroups = trioClassGroups(ctype);
    /** A character keeps only what differs from his class, so later changes of the class still reach him. */
    const ownValues = (values) => {
      const common = trioClassValues(planState(), ctype);
      const own = trioOwnOptions(planState(), targetChar), boosters = Object.fromEntries(TRIO_BOOSTERS.filter(([key]) => typeof own[key] === "boolean").map(([key]) => [key, own[key]]));
      return Object.assign(boosters, Object.fromEntries(Object.entries(values).filter(([key, value]) => typeof value === "number" ? Math.abs(value - Number(common[key])) > 1e-6 : value !== common[key])));
    };
    const buildPayload = (classVals, groupVals) => (targetChar
      ? { ...groupVals, characterOptions: { [targetChar]: ownValues(classVals) } }
      : { ...groupVals, classOptions: { [ctype]: classVals } });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        statusNode(panel, "Sending " + (targetChar || roleLabel) + " options...");
        await sendTrioControl(panel, "options", { options: buildPayload(collectTrioValues(form, classGroups), mergeTrioOptionValues(form, groups)) });
      } catch (error) { statusNode(panel, error.message, true); }
    });
    form.append(planPicker(panel));
    if (targetChar) form.append(make("div", { class: "pi-sub", text: "Only for " + targetChar + ". What you leave as it is follows the " + roleLabel + " settings." }));
    if (!targetChar) form.append(make("div", { class: "pi-sub", text: description }));
    const pages = [...groups.map((group) => [group.tab || group.title, renderOptionGroup(group, values)]), ...classGroups.map((group) => [group.tab || group.title, renderOptionGroup(group, trioClassValues(warrior, ctype, targetChar))])];
    form.append(...pages.map(([, page]) => page));
    const [note, discard] = sectionNav("class-" + ctype, form, pages, panel);
    footer(panel, note, make("span", { class: "pi-menu-status", "data-pi-dashboard-inline-status": "" }),
      targetChar ? themedButton("Use " + roleLabel + " Settings", () => sendTrioControl(panel, "options", { options: { ...trioSharedValues(), characterOptions: { [targetChar]: ownValues({}) } } }))
        : themedButton("Reset Defaults", () => sendTrioControl(panel, "options", { options: buildPayload(Object.fromEntries(classGroups.flatMap((group) => group.fields.map((field) => [field.key, TRIO_CLASS_DEFAULTS[ctype]?.[field.key] ?? TRIO_DEFAULTS[field.key]]))), trioSubsetDefaults(groups)) })),
      discard, themedButton("Apply & Save", () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })), "primary"));
    content.append(form);
  }
  const DUNGEON_KEY_BY_LABEL = {
    "Lair of the Dark Mage": { keyItem: "frozenkey", map: "winter_instance", entryMap: "winterland", label: "Frozen Cave Key" },
    "The Crypt": { keyItem: "cryptkey", map: "crypt", entryMap: "cave", label: "Crypt Key" },
    "The Spider Den": { keyItem: "spiderkey", map: "spider_instance", entryMap: "gateway", label: "Spider Key" },
    "The Tomb": { keyItem: "tombkey", map: "tomb", entryMap: "mansion", label: "Tomb Key" },
  };
  function dungeonKeyCounts(keyItem) {
    let bankCount = 0;
    let bagCount = 0;
    const locations = [];
    const qty = (item) => (item && item.name === keyItem ? Math.max(1, Number(item.q || 1)) : 0);
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value;
    const saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot")?.value || {};
    if (Array.isArray(bank?.tabs)) {
      bank.tabs.forEach((tab) => bankTabSlots(tab).forEach((item) => { bankCount += qty(item); }));
    } else {
      Object.keys(saved).filter((key) => /^items\d+$/.test(key) && Array.isArray(saved[key])).forEach((key) => {
        saved[key].forEach((item) => { bankCount += qty(item); });
      });
    }
    if (bankCount > 0) locations.push("Bank: " + bankCount);
    Array.from(new Set([MERCHANT_NAME, ...TEAM.map((member) => member.name)])).forEach((name) => {
      let memberCount = 0;
      (characterStateFor(name)?.inventory?.slots || []).forEach((item) => { memberCount += qty(item); });
      if (memberCount > 0) {
        bagCount += memberCount;
        locations.push(name + ": " + memberCount);
      }
    });
    return { total: bankCount + bagCount, bank: bankCount, bags: bagCount, locations };
  }
  function dungeonActiveTimerMs(mapName) {
    if (!mapName) return 0;
    let maxMs = 0;
    TEAM.forEach((member) => {
      const s = stateFor(member.name)?.s || characterStateFor(member.name)?.s || {};
      const ms = Number(s[mapName]?.ms || 0);
      if (Number.isFinite(ms) && ms > maxMs) maxMs = ms;
    });
    return maxMs;
  }
  const TRIO_AUTO_GOAL_NOTES = { exp: "The most XP per second, measured or estimated", gold: "The most gold and sellable loot per second", gear: "The best wearable upgrade the Trio can farm", upgrade: "The next items of the Gear Tiers guide", tracktrix: "Kill milestones that give permanent stats" };
  const SEASONAL_BOSS_EVENTS = { snowman: "holidayseason", grinch: "holidayseason", rudolph: "holidayseason", pinkgoo: "valentines", wabbit: "egghunt", tiger: "lunarnewyear" };
  /** Whether the season of a boss is on. Seasonal bosses are listed only then, or while they are ticked. */
  function huntSeasonOn(key) {
    if (!key || (window.S || {})[key]) return true;
    const end = Date.parse(MERCHANT_EVENT_CATALOG[key]?.endUtc || "");
    return ["holidayseason", "halloween"].includes(key) && Date.now() < end;
  }
  /** How many keys there are for a dungeon, and whether somebody still has to wait. */
  function huntKeyPill(meta) {
    const counts = dungeonKeyCounts(meta.keyItem), wait = dungeonActiveTimerMs(meta.map), where = counts.total + "× " + meta.label + " (" + counts.locations.join(", ") + ")";
    const pill = gxPill("", counts.total ? wait > 0 ? "gold" : "green" : "");
    pill.append(gxPicture(meta.keyItem, 20), counts.total ? "×" + counts.total + (wait > 0 ? " · " + merchantDuration(wait) : " ✓") : "No key");
    pill.title = !counts.total ? "Missing " + meta.label + ". Enter from " + meta.entryMap : wait > 0 ? where + ". Wait " + merchantDuration(wait) : "Ready: " + where;
    return pill;
  }
  function renderTrioHunt(content, panel) {
    const warrior = planState(), values = trioValues(warrior), current = first(warrior.monsterMode, warrior.selectedMonster, "auto"), ticked = isObject(warrior.interruptBossTypes) ? warrior.interruptBossTypes : {};
    const beasts = new Map((trioGameData.bestiary || []).map((monster) => [monster.id, monster])), fighting = warrior.bossInterruptActive ? String(warrior.bossInterruptActive) : "";
    const form = make("form", { style: { display: "contents" } }), dirty = () => { settingsDirty = true; };
    form.addEventListener("input", dirty);
    form.addEventListener("change", dirty);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const bosses = {}, activity = collectTrioValues(form, TRIO_HUNT_ACTIVITY_GROUPS);
      form.querySelectorAll("[data-boss-type]").forEach((input) => { if (input.checked) bosses[input.dataset.bossType] = true; });
      try {
        statusNode(panel, "Sending Trio Hunt to Warrior...");
        await sendTrioControl(panel, "hunt", { monsterMode: form.querySelector("[data-hunt-mode]").value || "auto", interruptBossTypes: bosses });
        if (Object.keys(activity).some((key) => activity[key] !== values[key])) {
          statusNode(panel, "Sending hunt activity options (cave / events / monster hunts) to Warrior...");
          await sendTrioControl(panel, "options", { options: Object.assign(trioSharedValues(), activity) });
        }
      } catch (error) { statusNode(panel, error.message, true); }
    });

    const target = make("select", { class: "gx-select", "data-hunt-mode": "", "aria-label": "What the Trio hunts" }), manual = make("optgroup", { label: "Manual targets" }), hero = make("div", { class: "gx-item th-hero" });
    appendTrioAutoTargetOptions(target);
    trioMonsterChoices(current).forEach((monster) => manual.append(make("option", { value: monster.type, text: monster.type === fighting ? "The hunt from before (" + monsterTitle(fighting) + " right now)" : trioMonsterOptionLabel(monster) })));
    target.append(manual);
    target.value = trioHuntModeValue(warrior);
    const drawHero = () => {
      const goal = /^auto_(.+)/.exec(target.value)?.[1], type = goal ? warrior.selectedMonster || "" : target.value, monster = beasts.get(type), before = fighting && target.value === fighting;
      hero.replaceChildren(...[type ? gxPicture(type, 54, { box: true, monster: true }) : make("span"),
        make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: goal ? "Auto - " + goal[0].toUpperCase() + goal.slice(1) : monsterTitle(type) }), make("small", { text: before ? "A ticked boss. The hunt from before goes on after the kill." : goal ? TRIO_AUTO_GOAL_NOTES[goal] || "" : monster ? `${formatNumber(monster.hp)} HP · ${formatNumber(monster.attack)} attack · ${formatNumber(monster.xp)} XP` : "" })),
        before ? gxPill("BOSS NOW", "sq red") : goal && type ? gxPill("Now: " + monsterTitle(type)) : null].filter(Boolean));
    };
    target.addEventListener("change", drawHero);
    drawHero();
    const lists = make("div", { class: "th-lists" });
    [["achievements", "Achievements", "Permanent stats from kills"], ["quick", "Quick Gear", "Your upgrade checklist"], ["bosses", "Boss List", "From easy to raid"], ...TRIO_GEAR_SLOT_ORDER.map((slot) => ["slot:" + slot, TRIO_GEAR_SLOT_LABELS[slot] || slot, "Who drops them"])].forEach(([view, label, note]) => {
      const button = make("button", { type: "button", class: "gx-item th-list" }, make("span", {}, make("b", { text: label }), make("small", { text: note })));
      button.addEventListener("click", () => openTrioHuntSubView(view));
      lists.append(button);
    });
    const targetPage = make("div", { class: "ev-page" }, make("div", { class: "gx-h", text: "Grinding target" }), hero, target, make("div", { class: "gx-label", text: (huntPlan() === "wolf" ? planLeader() + " farms this alone" : "The Trio farms this") + " whenever no ticked boss is up." }), make("div", { class: "gx-h", text: "Find a target" }), lists);

    const check = (key, value, on) => make("input", { type: "checkbox", class: "gx-check", checked: Boolean(on), [key]: value });
    const chips = (bosses, event) => {
      const grid = make("div", { class: "th-chips" });
      (bosses || []).flatMap((boss) => (boss.types || [boss.type]).filter(Boolean).map((type) => [boss.label || beasts.get(type)?.name || type, type])).forEach(([label, type]) => {
        if (!ticked[type] && !huntSeasonOn(event || SEASONAL_BOSS_EVENTS[type])) return;
        grid.append(make("label", { class: "th-chip", title: label + " (" + type + ")" }, check("data-boss-type", type, ticked[type]), gxPicture(type, 30, { monster: true }), make("span", { text: label })));
      });
      return grid;
    };
    const section = (title, grid, extra) => {
      const count = make("span", { class: "gx-label" }), show = () => { const all = grid.querySelectorAll("input[type=checkbox]"); count.textContent = Array.from(all).filter((input) => input.checked).length + " of " + all.length; };
      grid.addEventListener("change", show);
      show();
      const box = panelCard("");
      box.append(gxLine(make("span", { class: "gx-h", text: title }), count, make("span", { class: "gx-grow" }), extra || null), grid);
      return box;
    };
    const activity = (title, key, label, ...more) => { const box = panelCard(""); box.append(make("span", { class: "gx-h", text: title }), gxLine(make("label", { class: "th-chip" }, check("data-option-key", key, values[key]), make("span", { text: label })), ...more)); return box; };
    const longest = makeInput(TRIO_HUNT_ACTIVITY_GROUPS[0].fields.find((field) => field.key === "monsterHuntMaxMs"), values.monsterHuntMaxMs), tokens = leoCraftStock(false).get("monstertoken+0") || 0;
    longest.className = "gx-input";
    longest.style.width = "70px";
    const bossPage = make("div", { class: "ev-page" }, make("div", { class: "gx-label", text: huntPlan() === "wolf" ? "When a ticked boss appears, the Lone Wolf breaks off and fights it alone. Bosses for the Trio are ticked under Trio." : "When a ticked boss appears, the Trio breaks off, kills it and returns to its target." }));
    const dungeonPage = make("div", { class: "ev-page" }, activity("Cave of Many Dreams", "dailyCave", "Run it every day", gxButton("Cave guide", () => window.caracalCaveGuide?.(dashboardWindowZIndex))),
      activity("Daisy's Monster Hunts", "monsterHuntsEnabled", "Take her hunts first", make("label", { class: "gx-line", title: "Longest hunt to take on (5 to 28 minutes)" }, "Up to", longest, "min"), gxButton("Hunt guide", () => window.caracalHuntGuide?.(dashboardWindowZIndex)), make("span", { class: "gx-label", title: "In the bank and the Merchant's bags. A Network Card costs 2,000 Monster Tokens at Daisy.", text: `Network Card: ${formatNumber(tokens)} of 2,000 tokens` })));
    const byLabel = (a, b) => String(a.label || a.type || "").localeCompare(String(b.label || b.type || "")), holiday = (tier) => Number(/holiday|seasonal/i.test(tier.label));
    (trioGameData.bossTiers || []).slice().sort((a, b) => holiday(a) - holiday(b)).forEach((tier) => {
      const label = String(tier.label || ""), event = /halloween/i.test(label) ? "halloween" : /goobrawl/i.test(label) ? "goobrawl" : null, page = /dungeon|keyed/i.test(label) ? dungeonPage : bossPage;
      (tier.groups?.length ? tier.groups.slice().sort(byLabel) : [tier]).forEach((group) => {
        const grid = chips(group.bosses?.slice().sort(byLabel), event), key = DUNGEON_KEY_BY_LABEL[group.label];
        if (grid.childElementCount) page.append(section(group.label, grid, key && huntKeyPill(key)));
      });
    });
    if (!(trioGameData.bossTiers || []).length) bossPage.append(make("div", { class: "gx-label", text: "Boss data is unavailable in the cached game catalog." }));

    const tabs = gxPages("gx-line-tabs", "trio-hunt", [["target", "Target", false, targetPage], ["bosses", "Bosses", false, bossPage], ["dungeons", "Dungeons & Hunts", false, dungeonPage]]), top = make("div", { class: "gx-top" });
    if (fighting) top.append(make("div", { class: "th-now" }, gxPicture(fighting, 34, { monster: true }), make("span", {}, "Fighting ", make("b", { text: monsterTitle(fighting) }), " now. The hunt goes on after the kill.")));
    top.prepend(planPicker(panel));
    top.append(tabs.bar);
    form.append(top, make("div", { class: "gx-main" }, targetPage, bossPage, dungeonPage), make("div", { class: "gx-foot" }, make("span", { class: "gx-grow" }), gxButton("Close", () => panel.remove()), gxButton("Apply", () => form.requestSubmit(), "go")));
    tabs.show(gxTab["trio-hunt"] || "target");
    content.append(form);
  }
  const TRIO_QUICK_GEAR_TARGETS = [
    { label: "Boars", type: "boar", slots: ["ring", "cape"], drops: "Rings / Leather (leather can be exchanged for capes)" },
    { label: "Arctic Bees", type: "arcticbee", slots: ["ring"], drops: "Rings" },
    { label: "Stone Snakes", type: "osnake", slots: ["belt"], drops: "Belts" },
    { label: "Phoenix", type: "phoenix", slots: ["earring", "weapon"], drops: "Earrings / Fire Staff / Fire Sword" },
    { label: "Bats", type: "bat", slots: ["source"], drops: "Book of Knowledge" },
    { label: "Ghosts", type: "ghost", slots: ["amulet"], drops: "Amulets" },
    { label: "Pink Pom Poms", type: "pppompom", slots: ["amulet"], drops: "Amulets" },
    { label: "Fire Spirits", type: "fireroamer", slots: ["orb"], drops: "STR / DEX Orbs" },
    { label: "Green Pom Poms", type: "bbpompom", slots: ["orb"], drops: "VIT / INT Orbs" },
    { label: "Scorpions", type: "scorpion", slots: ["quiver"], drops: "Quivers" },
    { label: "Tortoise", type: "tortoise", slots: ["shield"], drops: "Shield" },
    { label: "Armadillos", type: "armadillo", slots: ["shield"], drops: "Shield" },
  ];
  const TRIO_GEAR_SLOT_ORDER = ["ring", "belt", "amulet", "earring", "orb", "weapon", "helmet", "chest", "pants", "shoes", "gloves", "shield", "quiver", "source", "cape", "tome", "misc_offhand"];
  const TRIO_GEAR_SLOT_LABELS = { ring: "Rings", belt: "Belts", amulet: "Amulets", earring: "Earrings", orb: "Orbs", weapon: "Weapons", helmet: "Helmets", chest: "Chests", pants: "Pants", shoes: "Shoes", gloves: "Gloves", shield: "Shields", quiver: "Quivers", source: "Books / Sources", cape: "Capes", tome: "Tomes", misc_offhand: "Other Offhands" };
  function trioHuntTargetLabel(type) { return trioGameData.monsters.find((monster) => monster.type === type)?.name || type; }
  function trioQuickGearTier(target, slot) {
    const record = (trioGameData.dropInfo || []).find((item) => item.type === target.type);
    const tiers = (record?.gear || []).filter((item) => item.type === slot && Number.isFinite(Number(item.tier))).map((item) => Number(item.tier));
    return tiers.length ? Math.min(...tiers) : null;
  }
  function trioHuntTargetButton(panel, type, label, detail, active, monster = null) {
    const button = themedButton("", () => {
      void sendTrioControl(panel, "hunt", { monsterMode: type });
    }, active ? "primary" : "normal");
    button.classList.add("pi-hunt-target-button");
    button.setAttribute("aria-pressed", active ? "true" : "false");
    button.style.width = "100%";
    button.style.textAlign = "left";
    if (detail) button.title = detail;
    const avatar = gameIcon(monster?.skin || type, "pi-hunt-target-avatar");
    avatar.setAttribute("role", "img");
    avatar.setAttribute("aria-label", (monster?.name || label) + " avatar");
    const copy = make("span", { class: "pi-hunt-target-copy" }, make("span", { class: "pi-hunt-target-name", text: label }));
    if (detail) copy.append(make("span", { class: "pi-hunt-target-detail", text: detail }));
    if (active) copy.append(make("span", { class: "pi-hunt-target-active", text: "ACTIVE TARGET" }));
    button.append(avatar, copy);
    return button;
  }
  function openTrioHuntSubView(view) {
    trioHuntSubView = view;
    const panel = openDashboard("trio-hunt-sub");
    const title = panel?.querySelector(".pi-title");
    if (title) title.textContent = view === "achievements" ? "Achievements" : view === "bosses" ? "Boss List" : view === "quick" ? "Quick Gear Targets" : (TRIO_GEAR_SLOT_LABELS[view.slice(5)] || view.slice(5)) + " Targets";
  }
  const TRIO_STAT_LABELS = { any: "any stat", hp: "HP", mp: "MP", str: "STR", dex: "DEX", int: "INT", vit: "VIT", for: "FOR", attack: "Attack", armor: "Armor", resistance: "Resistance", apiercing: "Armor piercing", rpiercing: "Resistance piercing",
    luck: "Luck %", gold: "Gold %", xp: "XP %", frequency: "Attack speed", crit: "Crit", evasion: "Evasion", reflection: "Reflection", dreturn: "Damage return", lifesteal: "Lifesteal", manasteal: "Manasteal", range: "Range", speed: "Speed", output: "Damage output", courage: "Courage",
    fzresistance: "Freeze resistance", stresistance: "Stun resistance", phresistance: "Phase resistance", pnresistance: "Poison resistance", firesistance: "Fire resistance" };
  function trioStatLabel(stat) { return TRIO_STAT_LABELS[stat] || stat; }
  function trioTracktrixStat() { return trioValues(planState()).tracktrixStat || "any"; }
  /** What kills have earned for good, per stat: { stat, have, max, left }. The account's best score counts for every character. Only monsters that can be hunted are listed as left. */
  function trioAchievementStats(bestiary, scores, huntable) {
    const stats = new Map();
    bestiary.forEach((monster) => (monster.achievements || []).forEach(([need, kind, stat, amount]) => {
      if (kind !== "stat") return;
      const row = stats.get(stat) || stats.set(stat, { stat, have: 0, max: 0, left: [] }).get(stat), score = scores.get(monster.id) || 0;
      row.max += amount;
      if (score >= need) row.have += amount;
      else if (huntable(monster.id)) row.left.push({ id: monster.id, name: monster.name, need, amount, kills: Math.ceil(need - score), work: (need - score) * monster.hp / amount });
    }));
    return Array.from(stats.values()).map((row) => ({ ...row, left: row.left.sort((a, b) => a.work - b.work) })).sort((a, b) => trioStatLabel(a.stat).localeCompare(trioStatLabel(b.stat)));
  }
  function renderTrioAchievements(body, panel, dataByType) {
    const record = entry("CaracAL.Tracktrix.v1")?.value, published = Array.isArray(record?.monsters) ? record.monsters : [], spawns = trioGameData.drops?.spawns || {};
    const scores = new Map(published.map((monster) => [monster.id, Math.max(Number(monster.score) || 0, Number(monster.maxScore) || 0)]));
    const state = planState(), chosen = trioTracktrixStat(), hunting = state.monsterMode === "auto" && state.autoTargetGoal === "tracktrix";
    const choose = async (stat) => { if (await sendTrioControl(panel, "options", { options: { ...trioSharedValues(), tracktrixStat: stat } })) await sendTrioControl(panel, "hunt", { monsterMode: "auto_tracktrix" }); };
    body.append(make("div", { class: "pi-sub", text: "Kill milestones give permanent stats to every character on your account. HUNT sends the team after the safe monster that gives most of that stat for the time." }));
    if (!published.length) return void body.append(make("div", { class: "pi-muted", text: "Waiting for the Merchant to publish the kill scores (he needs a Tracktrix)." }));
    const choosable = new Set(trioMonsterChoices("auto").map((monster) => monster.type));
    trioAchievementStats(Array.from(dataByType.values()), scores, (id) => choosable.has(id) && !!spawns[id]).forEach((row) => {
      const active = hunting && chosen === row.stat, button = themedButton(active ? "HUNTING" : "HUNT", () => void choose(active ? "any" : row.stat), active ? "primary" : "normal");
      button.disabled = !row.left.length; if (button.disabled) button.style.opacity = ".35"; button.title = active ? "Back to any stat" : "Hunt the milestones for " + trioStatLabel(row.stat);
      body.append(make("div", { style: { display: "grid", gridTemplateColumns: "140px 92px 1fr auto", gap: "10px", alignItems: "center", padding: "6px 2px", borderBottom: "1px solid var(--gx-edge)" } },
        make("span", { style: { fontWeight: "bold" }, text: trioStatLabel(row.stat) }), make("span", { style: { color: row.have ? "#f0c766" : "#888" }, text: Number(row.have.toFixed(2)) + " / " + Number(row.max.toFixed(2)) }),
        make("span", { class: "pi-muted", text: row.left.slice(0, 3).map((next) => next.name + " " + formatNumber(next.kills) + " more: +" + next.amount).join(" \u00b7 ") || "Only from bosses, events or dungeons" }), button));
    });
  }
  function renderTrioHuntSub(content, panel) {
    const view = trioHuntSubView;
    const warrior = planState();
    const current = first(warrior.monsterMode, warrior.selectedMonster, "auto");
    const body = make("div", { class: "pi-body" });
    const actions = make("div", { class: "pi-hunt-sub-actions" });
    actions.append(themedButton("BACK", () => { panel.remove(); stopRefresh(panel); openDashboard("trio-hunt"); }), themedButton("× CLOSE", () => { panel.remove(); stopRefresh(panel); }));
    body.append(actions);
    const chooseable = new Set(trioMonsterChoices(current).map((monster) => monster.type));
    const dataByType = new Map((trioGameData.bestiary || []).map((monster) => [monster.id, monster]));
    if (view === "achievements") renderTrioAchievements(body, panel, dataByType);
    else if (view === "bosses") {
      (trioGameData.bossTiers || []).forEach((tier) => {
        const block = make("section", { class: "pi-boss-tier" }, make("div", { class: "pi-boss-tier-title", text: tier.label }));
        const grid = make("div", { class: "pi-hunt-target-grid" });
        (tier.bosses || []).forEach((boss) => {
          (boss.types || [boss.type]).filter(Boolean).forEach((type) => {
            const monster = dataByType.get(type);
            if (!monster) return;
            const selectable = chooseable.has(type);
            const detail = "HP " + formatNumber(monster.hp) + " · ATK " + formatNumber(monster.attack) + " · XP " + formatNumber(monster.xp) + (selectable ? "" : " · Event/raid target");
            const button = trioHuntTargetButton(panel, type, boss.types ? monster.name : boss.label || monster.name, detail, current === type, monster);
            button.disabled = !selectable;
            grid.append(button);
          });
        });
        block.append(grid); body.append(block);
      });
      if (!(trioGameData.bossTiers || []).length) body.append(make("div", { class: "pi-muted", text: "Boss data is still loading. Refresh this panel after cached game data is available." }));
    } else {
      const quickRows = TRIO_QUICK_GEAR_TARGETS.filter((target) => view === "quick" || target.slots.includes(view.slice(5)));
      if (view === "quick" || view.startsWith("slot:")) {
        const slots = view === "quick" ? TRIO_GEAR_SLOT_ORDER : [view.slice(5)];
        slots.forEach((slot) => {
          const targets = quickRows.filter((target) => target.slots.includes(slot)).sort((a, b) => {
            const at = trioQuickGearTier(a, slot), bt = trioQuickGearTier(b, slot);
            if (at !== null && bt !== null && at !== bt) return at - bt;
            if (at !== null) return -1;
            if (bt !== null) return 1;
            return a.label.localeCompare(b.label);
          });
          if (!targets.length) return;
          body.append(make("div", { class: "pi-form-title", text: TRIO_GEAR_SLOT_LABELS[slot] || slot }));
          targets.forEach((target) => {
            const monster = dataByType.get(target.type);
            const tier = trioQuickGearTier(target, slot);
            const detail = (tier === null ? "Item tier unavailable · " : "Item tier " + tier + " · ") + (target.drops ? "Drops: " + target.drops + " · " : "") + (monster ? "HP " + formatNumber(monster.hp) + " · ATK " + formatNumber(monster.attack) : "Not present in current game data");
            const button = trioHuntTargetButton(panel, target.type, target.label, detail, current === target.type, monster);
            button.disabled = !chooseable.has(target.type);
            body.append(button);
          });
        });
        if (view.startsWith("slot:")) {
          const slot = view.slice(5);
          const grouped = new Map();
          (trioGameData.dropInfo || []).forEach((record) => (record.gear || []).filter((item) => item.type === slot).forEach((item) => {
            if (!grouped.has(item.id)) grouped.set(item.id, { item, monsters: new Map() });
            grouped.get(item.id).monsters.set(record.type, record.type);
          }));
          const drops = Array.from(grouped.values()).sort((a, b) => (a.item.tier ?? Number.MAX_SAFE_INTEGER) - (b.item.tier ?? Number.MAX_SAFE_INTEGER) || a.item.name.localeCompare(b.item.name));
          body.append(make("div", { class: "pi-form-title", text: "Live drop data" }));
          if (!drops.length) body.append(make("div", { class: "pi-muted", text: "No matching drops are available in the current cached game data." }));
          drops.forEach(({ item, monsters }) => {
            const block = make("section", { class: "pi-hunt-drop-group" }, make("div", { class: "pi-boss-tier-title", text: item.name + (item.tier === null ? "" : " · Tier " + item.tier) }));
            const grid = make("div", { class: "pi-hunt-target-grid" });
            Array.from(monsters.keys()).sort((a, b) => trioHuntTargetLabel(a).localeCompare(trioHuntTargetLabel(b))).forEach((type) => {
              const monster = dataByType.get(type);
              if (!monster || !chooseable.has(type)) return;
              const detail = "HP " + formatNumber(monster.hp) + " · ATK " + formatNumber(monster.attack) + " · XP " + formatNumber(monster.xp);
              grid.append(trioHuntTargetButton(panel, type, monster.name, item.name + " drop · " + detail, current === type, monster));
            });
            if (grid.childElementCount) block.append(grid);
            if (block.querySelector(".pi-hunt-target-grid")) body.append(block);
          });
        }
      }
    }
    content.append(body);
  }
  function trioHuntGoalButton(panel, goal, active) {
    const descriptions = {
      exp: "Measured or estimated XP per second",
      gold: "Gold plus NPC-valued loot per second",
      gear: "Highest NPC-value wearable upgrade the trio can grind",
      upgrade: "Hunt for the next Gear Tiers items",
      tracktrix: "Each safe monster to 1k, then the next achievement tier",
    };
    const button = themedButton("", () => void sendTrioControl(panel, "hunt", { monsterMode: "auto_" + goal }), active ? "primary" : "normal");
    button.setAttribute("aria-pressed", active ? "true" : "false");
    Object.assign(button.style, { width: "100%", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", textAlign: "left", padding: "7px 9px", margin: "0 0 5px", whiteSpace: "normal" });
    button.append(
      make("span", { style: { fontWeight: "bold" }, text: "AUTO - " + goal.toUpperCase() }),
      make("span", { style: { color: active ? "#ffd98a" : "#777", textAlign: "right" }, text: active ? "ACTIVE" : goal === "tracktrix" && trioTracktrixStat() !== "any" ? "Milestones that give " + trioStatLabel(trioTracktrixStat()) : descriptions[goal] }),
    );
    return button;
  }
  function trioHuntNavigationButton(view, label, detail) {
    const button = themedButton("", () => openTrioHuntSubView(view));
    button.classList.add("pi-hunt-nav");
    Object.assign(button.style, { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "3px", padding: "8px 9px", minHeight: "44px", whiteSpace: "normal" });
    button.append(
      make("span", { style: { display: "block", fontWeight: "bold" }, text: label }),
      make("span", { style: { display: "block", color: "#888", fontSize: "10px" }, text: detail }),
    );
    return button;
  }
  function renderTrioHuntCatalog(content, panel) {
    const warrior = planState();
    const current = first(warrior.monsterMode, warrior.selectedMonster, "auto");
    const autoGoal = warrior.autoTargetGoal || "exp";
    const isAuto = current === "auto";
    const body = make("div", { class: "pi-body" });
    body.append(make("div", { class: "pi-sub", text: "Choose an automatic goal or pick a manual target. Auto - Gear prioritizes the highest NPC-value wearable drop that improves the trio and can be safely farmed; every mode keeps the existing safety and formation checks." }));
    TRIO_AUTO_TARGET_GOALS.forEach((goal) => body.append(trioHuntGoalButton(panel, goal, isAuto && autoGoal === goal)));
    body.append(make("div", { class: "pi-hunt-menu-divider" }));
    body.append(make("div", { class: "pi-hunt-menu-title", text: "Open a target list" }));
    const nav = make("div", { class: "pi-hunt-navigation" });
    nav.append(
      trioHuntNavigationButton("bosses", "BOSS LIST", "Easy → raid tiers"),
      trioHuntNavigationButton("quick", "QUICK GEAR", "Your upgrade checklist"),
      trioHuntNavigationButton("achievements", "ACHIEVEMENTS", "Permanent stats from kills"),
    );
    body.append(nav, make("div", { class: "pi-hunt-menu-title", text: "Gear by slot" }));
    const slots = make("div", { class: "pi-hunt-navigation pi-hunt-slots" });
    TRIO_GEAR_SLOT_ORDER.forEach((slot) => slots.append(trioHuntNavigationButton("slot:" + slot, TRIO_GEAR_SLOT_LABELS[slot] || slot, "View drops by tier")));
    body.append(slots);
    body.append(make("div", { class: "pi-hunt-menu-footnote", text: "Gear-slot lists use G.drops.monsters plus G.drops.maps for matching spawn maps and global loot, including nested tables. Generic glitch pools are omitted. Bosses remain separate from normal progression." }));
    content.append(body);
  }
  function renderTrioInventory(content, panel) {
    const body = make("div", { class: "pi-body" });
    const grid = make("div", { class: "pi-inventory-members" });
    const savedScale = entry(TRIO_WINDOW_SCALE_KEY)?.value?.inventory;
    trioInventoryScale = Number.isFinite(Number(savedScale)) ? Math.max(0.35, Math.min(1.25, Number(savedScale))) : 0.7;
    const slotSize = 42;
    const cardWidth = Math.max(270, slotSize * 6 + 20);
    grid.style.gridTemplateColumns = `repeat(3, minmax(${cardWidth}px, 1fr))`;
    grid.style.minWidth = (cardWidth * 3 + 20) + "px";
    grid.style.zoom = String(trioInventoryScale);
    activeTrioTeam().forEach((member) => {
      const snapshot = trioInventorySnapshot(member.name);
      const items = Array.isArray(snapshot?.items) ? snapshot.items : Array.isArray(snapshot?.slots) ? snapshot.slots : [];
      const size = Math.max(0, Number(snapshot?.size || snapshot?.capacity) || items.length);
      const used = items.filter(Boolean).length;
      const age = snapshot?.updatedAt ? Math.max(0, Math.floor((Date.now() - timestamp(snapshot.updatedAt)) / 1000)) : null;
      const status = !snapshot ? "NO SNAPSHOT" : (age > 60 ? "STALE " + age + "s" : "SYNCED " + age + "s AGO");
      const card = make("section", { class: "pi-inventory-card", style: { minWidth: cardWidth + "px" } });
      const syncButton = themedButton("SYNC", () => sendTrioInventoryControl(panel, "sync", member.name), "normal");
      Object.assign(syncButton.style, { background: "#3d3218", color: "#ffe093", borderColor: "#d6a844", padding: "3px 6px", fontSize: "9px" });
      card.append(make("div", { class: "pi-inventory-head" },
        make("span", { style: { color: "#f0c766", fontWeight: "bold", fontSize: "13px" }, text: member.name }),
        make("span", { class: "pi-inventory-status" }, make("span", { class: "pi-muted", text: status + " · " + used + "/" + size }), syncButton)));
      if (snapshot && size > 0) {
        const slots = make("div", { class: "pi-inventory-grid" });
        slots.style.gridTemplateColumns = `repeat(6, ${slotSize}px)`;
        for (let index = 0; index < size; index += 1) {
          const item = items[index];
          const slot = make("div", { class: "pi-inventory-slot" + (item ? " has-item" : "") });
          slot.style.width = slotSize + "px"; slot.style.height = slotSize + "px"; slot.style.minHeight = slotSize + "px";
          if (item) {
            const quantity = item.q === undefined ? item.quantity : item.q;
            const level = item.level === undefined ? item.upgradeLevel : item.level;
            const icon = gameIcon(item.skin || item.name, "pi-catalog-icon", item);
            icon.style.width = "36px"; icon.style.height = "36px";
            slot.title = safeText(item.name || "Unknown item") + (Number(level) > 0 ? " +" + Number(level) : "") + (Number(quantity) > 1 ? " ×" + Number(quantity) : "");
            slot.append(icon);
          } else slot.title = "Empty slot " + (index + 1);
          slots.append(slot);
        }
        card.append(slots, make("div", { class: "pi-inventory-gold", text: "GOLD: " + (snapshot.gold !== undefined && snapshot.gold !== null && Number.isFinite(Number(snapshot.gold)) ? formatNumber(snapshot.gold) : "--") }));
      } else card.append(make("div", { class: "pi-inventory-empty", text: "No current inventory snapshot." }));
      grid.append(card);
    });
    body.append(grid);
    content.append(body);
  }
  function renderTrioRuntime(content, panel) {
    const runtimeEntry = entry(TRIO_RUNTIME_KEY);
    const runtime = isObject(runtimeEntry?.value) ? runtimeEntry.value : {};
    const publishedStatus = trioRosterStatus();
    const logEntry = entry(TRIO_WATCHDOG_LOG_KEY);
    const log = Array.isArray(logEntry?.value) ? logEntry.value : [];
    const body = make("div", { class: "pi-body" });
    body.append(make("div", { class: "pi-runtime-intro", text: "Choose whether each Trio character runs in a full window or native CODE mode. The Merchant watchdog restarts active characters whose heartbeat is stale and records the reason in Merchant LOG." }));
    const grid = make("div", { class: "pi-runtime-grid" });
    const runtimeButton = (label, title, handler, color) => {
      const button = themedButton(label, handler, color === "danger" ? "danger" : "primary");
      button.title = title;
      Object.assign(button.style, { padding: "4px 5px", font: "9px var(--gx-font)" });
      if (color === "purple") Object.assign(button.style, { background: "#292342", color: "#d4b9ff", borderColor: "#8b6dcc" });
      else if (color === "blue") Object.assign(button.style, { background: "var(--gx-tint)", color: "var(--gx-lime)", borderColor: "var(--gx-tint-edge)" });
      else if (color === "success") Object.assign(button.style, { background: "#1a2f1a", color: "#8eff8e", borderColor: "#44bb44" });
      return button;
    };
    TRIO.forEach((member) => {
      const saved = isObject(runtime[member.name]) ? runtime[member.name] : {};
      const state = stateFor(member.name);
      const isFresh = !!(state.updatedAt && Date.now() - timestamp(state.updatedAt) <= 15000);
      const liveStatus = isObject(publishedStatus?.members?.[member.name]) ? publishedStatus.members[member.name] : null;
      const mode = liveStatus?.mode === "window" || liveStatus?.mode === "headless" ? liveStatus.mode :
        state.runtimeMode === "window" || state.runtimeMode === "headless" ? state.runtimeMode : saved.mode === "window" ? "window" : "headless";
      const runnerState = String(liveStatus?.runnerState || "").toLowerCase();
      const active = liveStatus ? liveStatus.active === true : isFresh && state.runtimeActive !== false;
      const standby = publishedStatus?.leftOut === member.name;
      const explicitlyStopped = liveStatus ? liveStatus.explicitlyStopped === true : state.runtimeActive === false;
      const disengaged = mode === "headless" && runnerState === "active";
      const starting = mode === "headless" && ["starting", "loading"].includes(runnerState);
      const status = active ? "RUNNING" : standby ? "STANDBY" : explicitlyStopped ? "STOPPED" : disengaged ? "DISENGAGED" : starting ? "STARTING" : "OFFLINE";
      const statusColor = active ? "#66dd66" : disengaged ? "#ffb454" : starting ? "var(--gx-lime)" : "var(--gx-dim)";
      const lastWatchdog = log.slice().reverse().find((item) => item?.name === member.name);
      const card = make("article", { class: "pi-runtime-card" });
      const title = make("div", { style: { display: "flex", justifyContent: "space-between", gap: "6px", alignItems: "center" } },
        make("div", { class: "pi-value", style: { margin: "0" }, text: member.name }),
        make("div", { class: "pi-label", style: { color: statusColor }, text: status }));
      const statusText = active ? "ENGAGED" : standby ? "STANDBY" : explicitlyStopped ? "STOPPED" : disengaged ? "DISENGAGED" : starting ? "STARTING" : "NOT DETECTED";
      const modeText = mode === "window" ? "WINDOW" : "HEADLESS";
      card.append(title, make("div", { class: "pi-muted", text: "Current: " + modeText }),
        make("div", { class: "pi-muted", text: "CODE: " + statusText }),
        make("div", { class: "pi-muted", title: lastWatchdog?.reason || "", text: lastWatchdog ? "Watchdog: " + merchantDuration(Date.now() - timestamp(lastWatchdog.at)) + " ago — " + safeText(lastWatchdog.status).replaceAll("_", " ") : "Watchdog: no automatic restart recorded" }));
      const buttons = make("div", { class: "pi-runtime-buttons" });
      buttons.append(runtimeButton(mode === "window" ? "HEADLESS" : "WINDOW", "Switch " + member.name + " to " + (mode === "window" ? "headless CODE" : "window") + " mode", () => sendTrioRuntimeControl(panel, "mode", member.name), "purple"),
        runtimeButton("RESTART", "Restart " + member.name, () => sendTrioRuntimeControl(panel, "restart", member.name), "blue"),
        runtimeButton(active ? "STOP" : "START", (active ? "Stop " : "Start ") + member.name, () => sendTrioRuntimeControl(panel, "power", member.name), active ? "danger" : "success"));
      card.append(buttons); grid.append(card);
    });
    body.append(grid);
    content.append(body);
  }

  const MERCHANT_CONFIG_FIELDS = [
    { title: "COURIER", tab: "Courier", fields: [
      { path: "courier.enabled", label: "Enable courier service", type: "boolean", defaultValue: true },
      { path: "courier.autoJoinTrioServer", label: "Join leader server", type: "boolean", defaultValue: true },
      { path: "courier.serviceRange", label: "Service range", type: "number", min: 50, max: 1000, step: 10, defaultValue: 350 },
      { path: "courier.pickupWaitMs", label: "Pickup wait (ms)", type: "number", min: 1000, max: 120000, step: 1000, defaultValue: 20000 },
      { path: "courier.tripCooldownMs", label: "Trip cooldown (ms)", type: "number", min: 0, max: 3600000, step: 1000, defaultValue: 30000 },
      { path: "courier.shoppingGoldReserve", label: "Potion shopping reserve", type: "number", min: 0, max: 100000000, step: 1000, defaultValue: 10000 },
      { path: "courier.goldReserve", label: "Trio gold reserve", type: "number", min: 0, max: 100000000, step: 1000, defaultValue: 250000 },
      { path: "courier.personalHpStock", label: "Personal HP stock", type: "number", min: 0, max: 9999, step: 1, defaultValue: 5000 },
      { path: "courier.personalMpStock", label: "Personal MP stock", type: "number", min: 0, max: 9999, step: 1, defaultValue: 5000 },
    ]},
    { title: "INVENTORY AND PRODUCTION", tab: "Inventory", help: "Plain Fire weapons (+0, rule Bank) are turned into Essence of Fire, 10,000 gold each; anything upgraded is never touched. Better paying players: before he sells something with the rule Sell to a vendor, he looks at the stands in town and sells it to players whose buy orders pay more.", fields: [
      { path: "bank.enabled", label: "Enable banking", type: "boolean", defaultValue: true },
      { path: "overflow.enabled", label: "Enable overflow cleanup", type: "boolean", defaultValue: true },
      { path: "production.enabled", label: "Enable production", type: "boolean", defaultValue: true },
      { path: "sellToPlayers", label: "Sell to better paying players", type: "boolean", defaultValue: false },
      { path: "dismantleFireWeapons", label: "Dismantle plain Fire weapons", type: "boolean", defaultValue: true },
      { path: "bank.minimumFreeSlots", label: "Bank at free slots", type: "number", min: 0, max: 40, step: 1, defaultValue: 5 },
      { path: "overflow.triggerAtFreeSlots", label: "Cleanup at free slots", type: "number", min: 0, max: 40, step: 1, defaultValue: 12 },
      { path: "overflow.targetFreeSlots", label: "Cleanup target slots", type: "number", min: 0, max: 40, step: 1, defaultValue: 16 },
      { path: "bank.carryGold", label: "Gold to carry", type: "number", min: 0, max: 100000000000, step: 1000, defaultValue: 1000000 },
      { path: "production.minimumGold", label: "Production minimum gold", type: "number", min: 0, max: 100000000000, step: 1000, defaultValue: 100000 },
      { path: "production.reserveGold", label: "Production reserve gold", type: "number", min: 0, max: 100000000000, step: 1000, defaultValue: 500000 },
    ]},
    { title: "OPEN AND EXCHANGE", tab: "Open & Exchange", help: "He takes what is ticked from the bank to the right NPC between his other jobs and opens all of it. What comes out is sold, banked or kept by its rule in the Loot window. Locked and titled pieces stay. Before you tick Gem Fragments or Witch's Parcels: players often pay far more for them than the exchange gives, see Player Market.", fields: [
      { path: "holidayExchange.enabled", label: "Candy Canes, Mistletoe and Ornaments (in season)", type: "boolean", defaultValue: true },
      { path: "marketParcel.enabled", label: "Market Parcels", type: "boolean", defaultValue: true },
      ...Object.entries({ weaponbox: "Weapon Boxes", armorbox: "Armor Boxes", xbox: "Xmas Boxes", gem0: "Raw Emeralds", gem1: "Tiny Rubies", gemfragment: "Gem Fragments (50 each)", lostearring: "Gold Earrings (only +0)", seashell: "Seashells (20 each, from 400)", leather: "Leather (40 each)", witchparcel: "Witch's Parcels", candy0: "Rare Candy", candy1: "Candy", candypop: "Candy Pops (10 each)", mysterybox: "Mystery Boxes", troll: "T-Shirt Rolls", gift0: "Rare Gifts", gift1: "Gifts", anniversarygift: "Anniversary Gifts", sixcake: "Sixfold Cakes", goldenegg: "Golden Eggs", basketofeggs: "Baskets of Easter Eggs", redenvelope: "Red Envelopes", redenvelopev2: "Red Envelopes (2nd kind)", redenvelopev3: "Red Envelopes (3rd kind)", redenvelopev4: "Red Envelopes (4th kind)", greenenvelope: "Green Envelopes", brownenvelope: "Brown Envelopes", bugbountybox: "Bug Bounty Boxes", "5bucks": "Old Paper Money", cosmo0: "New Armor (cosmetic)", cosmo1: "New Make-up (cosmetic)", cosmo2: "New Hairdo (cosmetic)", cosmo3: "New Hat (cosmetic)", cosmo4: "New Accessory (cosmetic)", cosmo5: "New Misc. (cosmetic)" }).map(([id, label]) => (
        { path: "openBoxes." + id, label, type: "boolean", defaultValue: id === "xbox", stock: id })),
    ]},
    { title: "GATHERING AND OPTIONAL WORK", tab: "Jobs", fields: [
      { path: "gathering.enabled", label: "Enable gathering", type: "boolean", defaultValue: true },
      { path: "idle.returnAfterTasks", label: "Return after finite jobs", type: "boolean", defaultValue: true },
      { path: "idle.townAfterCourier", label: "Town after courier delivery", type: "boolean", defaultValue: true },
      { path: "mluck.enabled", label: "Enable mluck", type: "boolean", defaultValue: true },
      { path: "mluck.patrol.enabled", label: "Patrol main map route", type: "boolean", defaultValue: true },
      { path: "mluck.patrol.everyMinutes", label: "Minutes between patrols", type: "number", min: 1, max: 1440, step: 1, defaultValue: 45 },
      { path: "trioWatchdog.enabled", label: "Restart stale Trio scripts", type: "boolean", defaultValue: true },
      { path: "market.enabled", label: "Enable market stand", type: "boolean", defaultValue: false },
      { path: "ponty.enabled", label: "Enable Ponty flipping", type: "boolean", defaultValue: false },
      { path: "gathering.preferredSkill", label: "Preferred gathering", type: "select", options: [["auto", "Auto"], ["fishing", "Fishing"], ["mining", "Mining"]], defaultValue: "auto" },
    ]},
    { title: "SNOWBALLS AND FROST STAFF", tab: "Snowballs", help: "Works like the Golden Dart Gun, but free. While a ticked boss is up, he stands with the team and throws snowballs at it for a share of the drops. A Frost Staff in his bags makes each snowball far stronger; he puts it on for the throws. He goes to a dangerous boss only while it fights somebody else, and home when it turns on him. The Snowman is immune to snowballs.", fields: [
      { path: "bossHunt.snowballs", label: "Throw snowballs at ticked bosses", type: "boolean", defaultValue: true },
      ...Object.entries({ grinch: "Grinch", rudolph: "Reindeer (Rudolph)", icegolem: "Ice Golem", franky: "Franky", crabxx: "Giga Crab", dragold: "Dragold", mrpumpkin: "Mr. Pumpkin", mrgreen: "Mr. Green" }).map(([id, name], index) => (
        { path: "bossHunt.snowBosses." + id, label: name, type: "boolean", defaultValue: index < 5 })),
    ]},
    { title: "GOLDEN DART GUN", tab: "Dart gun", ledger: "boss", help: "Uses a gun you already carry. Choose bosses below. Each encounter uses its own gold limit or the default when set to 0. With both limits at 0 the merchant stays home. Shots spend gold and can earn loot, not combat XP.", fields: [
      { path: "bossHunt.enabled", label: "Join selected bosses", type: "boolean", defaultValue: false },
      { path: "bossHunt.goldPerBoss", label: "Default gold per encounter", type: "number", min: 0, max: 1000000000, step: 1, defaultValue: 0 },
      { path: "bossHunt.reserveGold", label: "Gold to keep on hand", type: "number", min: 0, max: 100000000000, step: 1, defaultValue: 500000 },
      { path: "bossHunt.minHpPercent", label: "Minimum HP (%)", type: "number", min: 1, max: 100, step: 1, defaultValue: 80 },
      ...Object.entries({ franky: "Franky", icegolem: "Ice Golem", dragold: "Dragold", mrpumpkin: "Mr. Pumpkin", mrgreen: "Mr. Green", snowman: "Snowman", crabxx: "Crabxx" }).flatMap(([id, name]) => [
        { path: "bossHunt.bosses." + id, label: name, type: "boolean", defaultValue: false },
        { path: "bossHunt.limits." + id, label: name + " gold limit", type: "number", min: 0, max: 1000000000, step: 1, defaultValue: 0 },
      ]),
    ]},
    { title: "MERCHANT LEVELING", tab: "Leveling", ledger: "donation", help: "Donations spend in-game gold. Set a cumulative budget and target level. The merchant checks the current server’s rate and can donate the whole remaining amount at once. Increase the total budget to authorize more. Daily limits reset at midnight UTC.", fields: [
      { path: "donation.enabled", label: "Donate for XP", type: "boolean", defaultValue: false },
      { path: "donation.targetLevel", label: "Stop at level", type: "number", min: 1, max: 100, step: 1, defaultValue: 60 },
      { path: "donation.goldBudget", label: "Total gold budget (0 disables)", type: "number", min: 0, max: 100000000000, step: 1, defaultValue: 0 },
      { path: "donation.dailyLimit", label: "Daily gold cap (0 unlimited)", type: "number", min: 0, max: 100000000000, step: 1, defaultValue: 0 },
      { path: "donation.minRate", label: "Minimum XP per gold", type: "select", numeric: true, options: [[4.8, "4.8 · Best only"], [4, "4.0 or better"], [3.2, "3.2 · Any rate"]], defaultValue: 4.8 },
      { path: "donation.keepGold", label: "Gold to keep on hand", type: "number", min: 0, max: 100000000000, step: 1, defaultValue: 500000 },
      { path: "donation.duringSweep", label: "Check Ponty stops for 4.8 XP/gold", type: "boolean", defaultValue: false },
      { path: "donation.useBank", label: "Allow bank withdrawals", type: "boolean", defaultValue: false },
      { path: "donation.bankReserve", label: "Gold to keep in bank", type: "number", min: 0, max: 100000000000, step: 1, defaultValue: 500000000 },
    ]},
  ];
  /** Why the Merchant donates or waits, from the saved settings and what he noted down. */
  function donationStatusText(donation, level, log, rates, carried) {
    const gold = (value) => Number(value).toLocaleString();
    if (level >= donation.targetLevel) return "level " + level + " reached the target of " + donation.targetLevel + ", so he does not donate. Raise the target to go on.";
    if (!donation.enabled) return "off.";
    if (!donation.goldBudget) return "waiting, because the total gold budget is 0.";
    if (Number(log?.spent) >= donation.goldBudget) return "stopped, because the total budget of " + gold(donation.goldBudget) + " gold is used up.";
    if (donation.dailyLimit && log?.day === new Date().toISOString().slice(0, 10) && Number(log.today) >= donation.dailyLimit) return "done for today, because the daily cap of " + gold(donation.dailyLimit) + " gold is reached.";
    if (!donation.useBank && carried <= donation.keepGold) return "waiting, because he carries only " + gold(carried) + " gold and must keep " + gold(donation.keepGold) + ". Allow bank withdrawals or keep less on hand.";
    const home = rates?.servers?.[rates.home];
    if (!home) return "waiting for the first look at the rate.";
    if (home.rate >= donation.minRate) return rates.home + " pays " + home.rate.toFixed(1) + " XP per gold, good enough. He donates when his current job is done.";
    const sweep = !donation.duringSweep ? "Choose a lower minimum rate, or let him check the other servers during Ponty sweeps."
      : Object.values(rates.servers).some((row) => row.rate === 4.8) ? "Another server paid 4.8 at the last look; he donates there on his next Ponty sweep."
        : "He looks for 4.8 on the other servers during every Ponty sweep. Choose a lower minimum rate to donate at once.";
    return "waiting for a better rate. " + rates.home + " pays " + home.rate.toFixed(1) + " XP per gold, and your minimum is " + Number(donation.minRate).toFixed(1) + ". " + sweep;
  }
  function merchantSettingsValue(value) {
    const raw = isObject(value?.value) ? value.value : value;
    if (!isObject(raw)) return {};
    if (isObject(raw.settings)) return clone(raw.settings);
    if (isObject(raw.config)) return clone(raw.config);
    if (["courier", "bank", "overflow", "production", "gathering", "lootRules"].some((key) => isObject(raw[key]))) return clone(raw);
    return {};
  }
  function merchantLootRulesValue(value) {
    const raw = isObject(value?.value) ? value.value : value;
    if (!isObject(raw)) return {};
    const nested = [raw.rules, raw.lootRules, raw.settings?.lootRules, raw.config?.lootRules];
    const rules = nested.find((candidate) => isObject(candidate));
    if (rules) return clone(rules);
    const ruleNames = Object.keys(raw).filter((name) => !["version", "updatedAt", "savedAt"].includes(name));
    return ruleNames.length && ruleNames.some((name) => {
      const rule = raw[name];
      return typeof rule === "string" || (isObject(rule) && (rule.action !== undefined || rule.excessAction !== undefined));
    }) ? clone(raw) : {};
  }
  function merchantLootContext() {
    const settingsEntries = merchantStorageEntries(MERCHANT_SETTINGS_KEY, ".MerchantConfigUI.settings", (key) => MERCHANT_SETTINGS_LEGACY_KEYS.includes(key));
    const settingsEntry = settingsEntries[0] || null;
    const wrapper = isObject(settingsEntry?.value) ? clone(settingsEntry.value) : { version: 1 };
    const settings = merchantSettingsValue(settingsEntry);
    settings.bank = isObject(settings.bank) ? settings.bank : {};
    settings.bank.keepItems = isObject(settings.bank.keepItems) ? settings.bank.keepItems : {};
    settings.bank.neverStore = isObject(settings.bank.neverStore) ? settings.bank.neverStore : {};
    settings.overflow = isObject(settings.overflow) ? settings.overflow : {};
    settings.overflow.neverSell = isObject(settings.overflow.neverSell) ? settings.overflow.neverSell : {};
    settings.production = isObject(settings.production) ? settings.production : {};
    settings.production.upgradeRules = Array.isArray(settings.production.upgradeRules) ? settings.production.upgradeRules : [];
    settings.production.compoundRules = Array.isArray(settings.production.compoundRules) ? settings.production.compoundRules : [];
    const settingsSources = settingsEntries
      .map((item) => ({ item, settings: merchantSettingsValue(item) }))
      .sort((left, right) => number(right.item?.value?.updatedAt) - number(left.item?.value?.updatedAt));
    ["upgradeRules", "compoundRules"].forEach((key) => {
      if (settings.production[key].length) return;
      const source = settingsSources.find((candidate) => Array.isArray(candidate.settings?.production?.[key]) && candidate.settings.production[key].length);
      if (source) settings.production[key] = clone(source.settings.production[key]);
    });
    settings.lootRules = isObject(settings.lootRules) ? settings.lootRules : {};
    const lootEntries = merchantStorageEntries(MERCHANT_LOOT_KEY, ".MerchantConfigUI.lootRules", (key) => key.startsWith(MERCHANT_LOOT_LEGACY_PREFIX));
    const primaryLootRules = merchantLootRulesValue(lootEntries[0]);
    const savedRules = Object.keys(primaryLootRules).length ? primaryLootRules : merchantLootRulesValue(lootEntries.find((item) => Object.keys(merchantLootRulesValue(item)).length));
    if (isObject(savedRules)) Object.keys(savedRules).forEach((name) => { settings.lootRules[name] = clone(savedRules[name]); });
    return { wrapper, settings };
  }
  function merchantLootInventoryNames() {
    const state = characterStateFor(MERCHANT_NAME) || {};
    const slots = Array.isArray(state.inventory?.slots) ? state.inventory.slots : [];
    return slots.map(itemKey).filter(Boolean);
  }
  function merchantLootObservedNames() {
    const names = new Set();
    const addItem = (item) => { if (item?.name) names.add(itemKey(item)); };
    const loot = entry("CaracAL.Loot.v2")?.value || entry(MERCHANT_NAME + ".CaracAL.Loot.v2")?.value || {};
    Object.keys(loot?.totals?.items || {}).forEach((name) => names.add(name));
    const bankEntry = entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2") || entry("CaracAL.Bank.v1") || entry(MERCHANT_NAME + ".CaracAL.Bank.v1") || entrySuffix(".CaracAL.Bank.v1");
    const bankSaved = entry("MerchantBankUI.BankSnapshot.v1") || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot");
    const bankRaw = bankEntry?.value || bankSaved?.value || {};
    const bank = isObject(bankRaw?.value) ? bankRaw.value : bankRaw;
    if (Array.isArray(bank?.tabs)) bank.tabs.forEach((tab) => (Array.isArray(tab?.slots) ? tab.slots : (Array.isArray(tab?.items) ? tab.items : [])).forEach(addItem));
    else Object.keys(bank || {}).filter((key) => /^items\d+$/.test(key) && Array.isArray(bank[key])).forEach((key) => bank[key].forEach(addItem));
    [MERCHANT_NAME, ...TEAM.map((member) => member.name), ...activeTrioTeam().map((member) => member.name)]
      .filter((name, index, all) => name && all.indexOf(name) === index)
      .forEach((name) => (characterStateFor(name)?.inventory?.slots || []).forEach(addItem));
    return Array.from(names);
  }
  function merchantLootItemDefinition(name) {
    const item = gameCatalogItem(name);
    return isObject(item?.definition) ? item.definition : (item || {});
  }
  function merchantLootItemLabel(name) {
    const [base, title] = String(name).split("@");
    if (title) return (ITEM_TITLES[title]?.[0] || title[0].toUpperCase() + title.slice(1)) + " " + merchantLootItemLabel(base);
    const item = gameCatalogItem(name);
    const match = /^(cscroll|scroll)(\d+)$/.exec(String(name));
    if (match && (!item?.name || item.name === name || item.name === "Scroll" || item.name === "Compound Scroll")) {
      return (match[1] === "cscroll" ? "Compound Scroll " : "Upgrade Scroll ") + match[2];
    }
    return item?.name || String(name).replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }
  function merchantNeverSellName(settings, name) {
    name = String(name).split("@")[0];
    const seasonal = settings.seasonal;
    const marketParcelProtected = name === "marketparcel" && (!seasonal || seasonal.preserveMarketParcels !== false);
    const seasonalProtected = seasonal?.enabled && seasonal.preserveMarketParcels && Array.isArray(seasonal.merrit?.exchangeItems) && seasonal.merrit.exchangeItems.includes(name);
    return MERCHANT_HIDDEN_LOOT_ITEMS.has(name) || MERCHANT_GATHERING_TOOL_ITEMS.has(name) || marketParcelProtected || seasonalProtected;
  }
  function merchantLootCategory(settings, name) {
    if (merchantNeverSellName(settings, name)) return MERCHANT_GATHERING_TOOL_ITEMS.has(name) ? "tools" : "misc";
    const definition = merchantLootItemDefinition(name);
    const type = String(definition.type || "").toLowerCase();
    const weaponType = String(definition.wtype || "").toLowerCase();
    if (weaponType === "rod" || weaponType === "pickaxe") return "tools";
    if (["helmet", "chest", "pants", "shoes", "gloves", "amulet", "belt", "ring", "armor"].includes(type)) return "armor";
    if (definition.wtype || type === "weapon" || ["wblade", "staff", "bow", "crossbow", "dagger", "claw", "fist", "stars"].includes(type)) return "weapons";
    const item = merchantLootInventoryNames().map((itemName) => itemName === name ? characterStateFor(MERCHANT_NAME)?.inventory?.slots?.find((slot) => itemKey(slot) === itemName) : null).find(Boolean);
    if (definition.s || definition.stackable || Number(item?.q ?? item?.quantity) > 1) return "stackable";
    return "misc";
  }
  function merchantLootNames(settings, tab = merchantLootTab) {
    const names = new Set(merchantLootObservedNames());
    merchantLootInventoryNames().forEach((name) => names.add(name));
    [settings.bank.keepItems, settings.bank.neverStore, settings.overflow.neverSell, settings.lootRules].forEach((group) => Object.keys(group || {}).forEach((name) => names.add(name)));
    settings.production.upgradeRules.concat(settings.production.compoundRules).forEach((rule) => { if (rule?.name) names.add(rule.name); });
    return Array.from(names).filter((name) => tab === "all" || merchantLootCategory(settings, name) === tab).sort((left, right) => merchantLootItemLabel(left).localeCompare(merchantLootItemLabel(right)) || left.localeCompare(right));
  }
  function merchantLootNormalizeAction(action) {
    const value = typeof action === "string" ? action.toLowerCase() : action;
    if (value === "inventory" || value === "protect") return "keep";
    if (value === "combine") return "upgrade";
    return ["keep", "bank", "sell", "upgrade"].includes(value) ? value : "auto";
  }
  function merchantLootNormalizeExcessAction(action) {
    const value = typeof action === "string" ? action.toLowerCase() : action;
    return ["sell", "bank", "keep"].includes(value) ? value : "sell";
  }
  function merchantLootNormalizeBankLimit(limit) {
    const value = Math.floor(Number(limit));
    return limit !== null && limit !== "" && value >= 1 && value <= 1e9 ? value : null;
  }
  function merchantLootRule(settings, name) {
    const rule = settings.lootRules[name];
    if (!rule) return null;
    const action = merchantLootNormalizeAction(isObject(rule) ? rule.action : rule);
    return action === "auto" ? null : { action, excessAction: action === "upgrade" ? merchantLootNormalizeExcessAction(rule.excessAction) : null, bankLimit: action === "bank" ? merchantLootNormalizeBankLimit(rule.bankLimit) : null };
  }
  function merchantLootAction(settings, name) {
    const rule = merchantLootRule(settings, name);
    if (rule) return rule.action;
    if (settings.bank.keepItems[name] || settings.bank.neverStore[name] || settings.overflow.neverSell[name]) return "keep";
    return "auto";
  }
  function merchantLootExcessAction(settings, name) {
    const rule = merchantLootRule(settings, name);
    return rule?.action === "upgrade" ? rule.excessAction : "sell";
  }
  function merchantLootDisplayAction(settings, name) { return merchantLootDraft[name]?.action || merchantLootAction(settings, name); }
  function merchantLootDisplayExcessAction(settings, name) { return merchantLootDraft[name]?.excessAction || merchantLootExcessAction(settings, name); }
  function merchantLootBankLimit(settings, name) { return merchantLootRule(settings, name)?.bankLimit || null; }
  function merchantLootDisplayBankLimit(settings, name) { return merchantLootDraft[name] ? merchantLootDraft[name].bankLimit || null : merchantLootBankLimit(settings, name); }
  function merchantLootBankCount(name) {
    const bank = entry("MerchantBankUI.BankSnapshot.v1")?.value || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot")?.value || {};
    return Object.keys(bank).filter((key) => /^items\d+$/.test(key) && Array.isArray(bank[key]))
      .reduce((total, key) => total + bank[key].reduce((sum, item) => sum + (itemKey(item) === name ? Number(item.q) || 1 : 0), 0), 0);
  }
  function merchantLootSetRule(settings, name, action, excessAction, bankLimit) {
    action = merchantLootNormalizeAction(action);
    delete settings.bank.keepItems[name];
    delete settings.bank.neverStore[name];
    delete settings.overflow.neverSell[name];
    if (action === "auto") delete settings.lootRules[name];
    else if (action === "keep") { settings.lootRules[name] = { action: "keep" }; settings.bank.keepItems[name] = true; settings.overflow.neverSell[name] = true; }
    else if (action === "bank") { const limit = merchantLootNormalizeBankLimit(bankLimit); settings.lootRules[name] = limit ? { action: "bank", bankLimit: limit } : { action: "bank" }; settings.overflow.neverSell[name] = true; }
    else if (action === "sell") settings.lootRules[name] = { action: "sell" };
    else if (action === "upgrade") settings.lootRules[name] = { action: "upgrade", excessAction: merchantLootNormalizeExcessAction(excessAction) };
  }
  async function merchantLootPersist(wrapper, settings, panel, applyPanel = "loot") {
    const updatedAt = Date.now();
    await writeEntries({
      [MERCHANT_SETTINGS_KEY]: { ...wrapper, version: wrapper.version || 1, updatedAt, settings },
      [MERCHANT_LOOT_KEY]: { version: 1, updatedAt, rules: clone(settings.lootRules || {}) },
    });
    return sendMerchantSettingsApply(panel, applyPanel);
  }
  function merchantLootExportData(settings) {
    const rules = {};
    merchantLootNames(settings, "all").forEach((name) => {
      const action = merchantLootDisplayAction(settings, name);
      if (action !== "auto") rules[name] = action === "upgrade" ? { action, excessAction: merchantLootDisplayExcessAction(settings, name) } : { action };
      if (action === "bank" && merchantLootDisplayBankLimit(settings, name)) rules[name].bankLimit = merchantLootDisplayBankLimit(settings, name);
    });
    return { type: MERCHANT_LOOT_EXPORT_TYPE, version: 1, exportedAt: new Date().toISOString(), rules };
  }
  async function merchantLootClipboardWrite(text) { if (!navigator.clipboard?.writeText) throw new Error("Clipboard write is unavailable"); await navigator.clipboard.writeText(text); }
  async function merchantLootClipboardRead() { if (!navigator.clipboard?.readText) throw new Error("Clipboard read is unavailable"); return navigator.clipboard.readText(); }
  function merchantLootImportData(text, settings) {
    let data;
    try { data = JSON.parse(String(text || "").trim()); } catch (_) { return { error: "That text is not valid JSON." }; }
    if (!data || typeof data !== "object" || Array.isArray(data)) return { error: "That JSON does not contain loot settings." };
    if (data.type !== undefined && data.type !== MERCHANT_LOOT_EXPORT_TYPE) return { error: "That JSON is not an exported loot settings file." };
    const source = data.rules !== undefined ? data.rules : (data.type === undefined ? data : null);
    if (!source || typeof source !== "object" || Array.isArray(source)) return { error: "No loot rules found in that JSON." };
    const rules = {}; let count = 0; let skipped = 0;
    Object.keys(source).forEach((name) => {
      const sourceRule = source[name];
      const action = merchantLootNormalizeAction(isObject(sourceRule) ? sourceRule.action : sourceRule);
      const known = !!gameCatalogItem(name) || merchantLootNames(settings, "all").includes(name);
      if (action === "auto") return;
      if (!known) { skipped++; return; }
      rules[name] = { action, excessAction: action === "upgrade" ? merchantLootNormalizeExcessAction(sourceRule?.excessAction) : undefined, bankLimit: action === "bank" ? merchantLootNormalizeBankLimit(sourceRule?.bankLimit ?? null) : null }; count++;
    });
    return count ? { rules, count, skipped } : { error: "No usable loot rules found" + (skipped ? " (unknown or protected items were skipped)." : ".") };
  }
  let merchantLootSearch = "";
  /** A search looks through the whole game catalog; without one, only found or classified items are listed. */
  function merchantLootSearchNames(settings) {
    const wanted = merchantLootSearch.trim().toLowerCase();
    return Array.from(new Set([...merchantPontyAllNames(), ...merchantLootNames(settings, "all")].filter((name) => name.toLowerCase().includes(wanted) || merchantLootItemLabel(name).toLowerCase().includes(wanted)).concat(titledItemNames(wanted))))
      .sort((left, right) => merchantLootItemLabel(left).localeCompare(merchantLootItemLabel(right)) || left.localeCompare(right));
  }
  const LOOT_POLICIES = ["auto", "keep", "bank", "sell", "upgrade"], LOOT_REVIEWED_KEY = "caracal-loot-reviewed";
  const lootUi = { chip: "all", sort: "name", picked: new Set(), more: 0 };
  const lootReviewed = () => new Set(parseJson(window.localStorage.getItem(LOOT_REVIEWED_KEY) || "[]") || []);
  function lootReview(names) { window.localStorage.setItem(LOOT_REVIEWED_KEY, JSON.stringify([...new Set([...lootReviewed(), ...names])])); }
  /** Notes a change of one item, or forgets it when it is back to what is saved. */
  function lootChange(settings, name, patch) {
    const saved = { action: merchantLootAction(settings, name), excessAction: merchantLootExcessAction(settings, name), bankLimit: merchantLootBankLimit(settings, name) };
    const next = { action: merchantLootDisplayAction(settings, name), excessAction: merchantLootDisplayExcessAction(settings, name), bankLimit: merchantLootDisplayBankLimit(settings, name), ...patch };
    const same = next.action === saved.action && (next.action !== "upgrade" || next.excessAction === saved.excessAction) && (next.action !== "bank" || (next.bankLimit || null) === saved.bankLimit);
    if (same) delete merchantLootDraft[name];
    else merchantLootDraft[name] = next;
    settingsDirty = Object.keys(merchantLootDraft).length > 0;
  }
  /** Pieces of every item in the bank and in the bags of the team. */
  function lootStock() {
    const stock = new Map(), add = (item, place) => { if (!item?.name) return; const key = itemKey(item), own = stock.get(key) || { bank: 0, bag: 0 }; own[place] += Number(item.q ?? item.quantity) || 1; stock.set(key, own); };
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value;
    (Array.isArray(bank?.tabs) ? bank.tabs : []).forEach((tab) => bankTabSlots(tab).forEach((item) => add(item, "bank")));
    [...new Set([MERCHANT_NAME, ...TEAM.map((member) => member.name)])].forEach((name) => (characterStateFor(name)?.inventory?.slots || []).forEach((item) => add(item, "bag")));
    return stock;
  }
  const lootSignature = () => JSON.stringify([entry("CaracAL.Bank.v2")?.value?.updatedAt, entry(MERCHANT_LOOT_KEY)?.value?.updatedAt, entry(MERCHANT_SETTINGS_KEY)?.value?.updatedAt, characterStateFor(MERCHANT_NAME)?.inventory?.used]);

  async function lootSave(panel) {
    try {
      const { wrapper, settings } = merchantLootContext();
      Object.entries(merchantLootDraft).forEach(([name, draft]) => merchantLootSetRule(settings, name, draft.action, draft.excessAction, draft.bankLimit));
      lootReview(Object.keys(merchantLootDraft));
      const answer = await merchantLootPersist(wrapper, settings, panel, "loot");
      merchantLootDraft = {};
      settingsDirty = false;
      renderActive(panel);
      if (answer?.ok) statusNode(panel, "Saved. The Merchant uses the new policies now.");
    } catch (error) { statusNode(panel, error.message || "The loot policies could not be saved.", true); }
  }
  /** An imported list becomes unsaved changes, so it can be looked at before it is applied. */
  function lootImport(panel, settings, text) {
    const parsed = merchantLootImportData(text, settings);
    if (parsed.error) return parsed.error;
    [...new Set([...merchantLootNames(settings, "all"), ...Object.keys(parsed.rules)])].forEach((name) => lootChange(settings, name, { action: "auto", ...parsed.rules[name] }));
    renderActive(panel);
    statusNode(panel, `${parsed.count} rules read, ${Object.keys(merchantLootDraft).length} differ from yours${parsed.skipped ? `, ${parsed.skipped} unknown items left out` : ""}. Apply & Save keeps them.`);
    return "";
  }

  function renderMerchantLoot(content, panel) {
    const { settings } = merchantLootContext(), stock = lootStock(), reviewed = lootReviewed(), all = merchantLootNames(settings, "all"), wanted = merchantLootSearch.trim();
    panel._lootSeen = lootSignature();
    const action = (name) => merchantLootDisplayAction(settings, name), value = (name) => Number(gameCatalogItem(name)?.value) || 0, held = (name) => stock.get(name) || { bank: 0, bag: 0 };
    const isNew = (name) => merchantLootAction(settings, name) === "auto" && !reviewed.has(name) && (held(name).bank + held(name).bag > 0) && !merchantNeverSellName(settings, name);
    const rows = new Map(), top = make("div", { class: "gx-top" }), main = make("div", { class: "gx-main" }), chips = make("div", { class: "gx-line" }), bulk = make("div", { class: "gx-line", style: { padding: "7px 10px", border: "1px solid var(--gx-line)", borderRadius: "9px" } }), foot = make("div", { class: "gx-foot" }), list = make("div", { class: "lp-list" });
    const count = () => LOOT_POLICIES.reduce((sum, policy) => ({ ...sum, [policy]: all.filter((name) => action(name) === policy).length }), {});
    const fresh = all.filter(isNew);

    const actions = (name) => make("div", { class: "lp-acts" }, ...LOOT_POLICIES.filter((policy) => policy !== "upgrade" || !name.includes("@")).map((policy) => {
      const on = action(name) === policy, button = loginOnly(make("button", { type: "button", class: "lp-act " + policy + (on && !(policy === "auto" && fresh.includes(name) && !merchantLootDraft[name]) ? " on" : ""), text: policy[0].toUpperCase() + policy.slice(1) }));
      button.setAttribute("aria-pressed", String(on));
      button.addEventListener("click", () => { if (policy === "auto" && isNew(name)) { lootReview([name]); lootChange(settings, name, { action: "auto" }); renderActive(panel); return; } lootChange(settings, name, { action: policy }); redraw(name); });
      return button;
    }));
    const limits = (name) => {
      const policy = action(name);
      if (merchantNeverSellName(settings, name)) return gxPill("Protected", "sq green");
      if (policy === "upgrade") return gxSelect([["sell", "Excess: Sell"], ["bank", "Excess: Bank"], ["keep", "Excess: Keep"]], merchantLootDisplayExcessAction(settings, name), (excessAction) => { lootChange(settings, name, { excessAction }); redraw(name); }, true);
      if (policy === "auto" && name.includes("@")) return make("span", { class: "t-dim", text: "Like the plain one, never sold", title: "Without a policy of its own it follows the plain item, but goes to the bank where that one is sold" });
      if (policy !== "bank") return make("span", { class: "t-dim", text: "—" });
      const limit = merchantLootDisplayBankLimit(settings, name), toggle = gxSwitch(Boolean(limit), (on) => { lootChange(settings, name, { bankLimit: on ? Math.max(1, held(name).bank) : null }); redraw(name); }, limit ? "" : make("span", { class: "t-dim", text: "No limit" }), "Most the bank may hold. New finds over it are sold, what is already banked stays.");
      if (!limit) return toggle;
      const number = make("input", { class: "gx-input small", type: "number", min: "1", step: "1", value: limit, style: { width: "74px" }, title: "Most to keep in the bank" });
      number.addEventListener("change", () => { lootChange(settings, name, { bankLimit: merchantLootNormalizeBankLimit(number.value) || 1 }); redraw(name); });
      return gxLine(toggle, number);
    };
    const line = (name) => {
      const own = held(name), pick = make("input", { type: "checkbox", class: "gx-check", checked: lootUi.picked.has(name), "aria-label": "Select " + merchantLootItemLabel(name) });
      pick.addEventListener("change", () => { if (pick.checked) lootUi.picked.add(name); else lootUi.picked.delete(name); tools(); });
      const parts = [own.bank || !own.bag ? "Bank: " + formatNumber(own.bank) : "", own.bag ? "Bags: " + formatNumber(own.bag) : "", value(name) ? compact(value(name)) + " g" : ""].filter(Boolean);
      const row = make("div", { class: "lp-row" + (merchantLootDraft[name] ? " edited" : "") }, pick, gxPicture(name, 32), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: merchantLootItemLabel(name), title: merchantLootItemLabel(name) }), make("code", { text: name })), make("span", { text: parts.join(" · "), title: "Pieces in the bank and in the team's bags, and the item's base value" }), actions(name), limits(name));
      rows.set(name, row);
      return row;
    };
    const redraw = (name) => { const old = rows.get(name); if (old) old.replaceWith(line(name)); numbers(); bottom(); };
    const numbers = () => {
      const sum = count(), chip = (id, label, amount) => { const button = make("button", { type: "button", class: "lp-chip " + id + (lootUi.chip === id ? " on" : "") }, label, make("b", { text: formatNumber(amount) })); button.setAttribute("aria-pressed", String(lootUi.chip === id)); button.addEventListener("click", () => { lootUi.chip = id; lootUi.more = 0; fill(); numbers(); }); return button; };
      chips.replaceChildren(chip("all", "All", all.length), chip("new", "New Finds", fresh.length), ...LOOT_POLICIES.map((policy) => chip(policy, policy[0].toUpperCase() + policy.slice(1), sum[policy])));
      gxSide(panel, gxPill(formatNumber(all.length - sum.auto) + " Rules"), gxPill(sum.bank + " Bank", "gold"), gxPill(sum.sell + " Sell", "red"), gxPill(sum.upgrade + " Upgrade", "blue"));
    };
    const tools = () => {
      const picked = [...lootUi.picked], set = (policy) => { picked.filter((name) => policy !== "upgrade" || !name.includes("@")).forEach((name) => lootChange(settings, name, { action: policy })); lootUi.picked.clear(); fill(); numbers(); bottom(); };
      const button = (label, run) => { const node = gxButton(label, run, "small"); node.disabled = !picked.length; return node; };
      bulk.replaceChildren(make("span", { class: "t-dim", text: picked.length + " selected" }), button("Set Keep", () => set("keep")), button("Set Bank", () => set("bank")), button("Set Sell", () => set("sell")), button("Set Upgrade", () => set("upgrade")), button("Clear", () => { lootUi.picked.clear(); fill(); }), make("span", { class: "gx-grow" }),
        gxSelect([["name", "Sort: Name A–Z"], ["stock", "Sort: Bank stock"], ["value", "Sort: Value"], ["policy", "Sort: Policy"]], lootUi.sort, (sort) => { lootUi.sort = sort; fill(); }, true));
    };
    const bottom = () => {
      const changed = Object.keys(merchantLootDraft).length, save = gxButton("Apply & Save", () => void lootSave(panel), "go");
      save.disabled = !changed;
      foot.replaceChildren(...(changed ? [make("span", {}, make("i", { style: { display: "inline-block", width: "8px", height: "8px", marginRight: "8px", borderRadius: "50%", background: "#fbab3b" } }), changed + " unsaved change" + (changed === 1 ? "" : "s")), gxButton("Discard", () => { merchantLootDraft = {}; settingsDirty = false; renderActive(panel); }, "link")] : [make("span", { text: "Everything is saved" })]), make("span", { class: "gx-grow" }),
        gxButton("Import", async () => { let text = ""; try { text = await merchantLootClipboardRead(); } catch (_) { } if (lootImport(panel, settings, text)) io("", "Paste the exported list here."); }), gxButton("Export", async () => { const text = JSON.stringify(merchantLootExportData(settings), null, 2); try { await merchantLootClipboardWrite(text); statusNode(panel, "The loot policies are in your clipboard."); } catch (_) { io(text, "Copy this list."); } }), gxButton("Close", () => { panel.remove(); stopRefresh(panel); }), save);
    };
    const io = (text, note) => {
      const box = make("textarea", { class: "gx-input", spellcheck: false, value: text, style: { width: "100%", minHeight: "110px" } }), hint = make("span", { class: "gx-label", text: note }), card = make("div", { class: "gx-card", style: { display: "grid", gap: "8px", flexShrink: "0" } }, hint, box, gxLine(gxButton("Read this list", () => { hint.textContent = lootImport(panel, settings, box.value) || hint.textContent; }, "go small"), gxButton("Cancel", () => card.remove(), "small")));
      main.prepend(card);
      box.focus();
    };
    const fill = () => {
      const names = wanted ? merchantLootSearchNames(settings) : all.filter((name) => merchantLootTab === "all" || merchantLootCategory(settings, name) === merchantLootTab), listed = names.filter((name) => lootUi.chip === "all" || (lootUi.chip === "new" ? fresh.includes(name) : action(name) === lootUi.chip) || merchantLootDraft[name] && !wanted);
      const order = { stock: (a, b) => held(b).bank - held(a).bank, value: (a, b) => value(b) - value(a), policy: (a, b) => LOOT_POLICIES.indexOf(action(a)) - LOOT_POLICIES.indexOf(action(b)) }[lootUi.sort] || (() => 0);
      const callout = !wanted && fresh.length && ["all", "new"].includes(lootUi.chip) ? fresh.filter((name) => names.includes(name)) : [], rest = listed.filter((name) => !callout.includes(name)).sort((a, b) => order(a, b) || merchantLootItemLabel(a).localeCompare(merchantLootItemLabel(b)));
      rows.clear();
      list.replaceChildren(make("div", { class: "lp-head" }, make("span"), make("span"), make("span", { text: "Item" }), make("span", { text: "Stock / value" }), make("span", { text: "Policy (one-click)" }), make("span", { text: "Limit / excess" })), ...rest.map(line));
      if (!rest.length) list.append(make("div", { class: "gx-label", style: { padding: "14px" }, text: callout.length ? "Everything else has a policy." : "No items match." }));
      const old = main.querySelector(".lp-new");
      if (callout.length) {
        const box = make("section", { class: "lp-new" }, make("header", {}, make("span", { text: `NEEDS REVIEW — ${callout.length} NEW FIND${callout.length === 1 ? "" : "S"}` }), make("span", { class: "gx-grow" }), gxButton("Leave all on Auto", () => { lootReview(callout); renderActive(panel); }, "small")), ...callout.map(line));
        if (old) old.replaceWith(box); else main.prepend(box);
      } else old?.remove();
      tools();
    };
    const search = make("input", { type: "search", class: "gx-input", placeholder: "🔍  Search every item in the game, also titled ones: shiny bow", value: merchantLootSearch, "data-loot-search": "", style: { flex: "1", minWidth: "200px" } });
    search.addEventListener("input", () => { merchantLootSearch = search.value; const caret = search.selectionStart; renderActive(panel); const next = panel.querySelector("[data-loot-search]"); next?.focus(); next?.setSelectionRange(caret, caret); });
    const title = panel.querySelector(".pi-title");
    title.title = "Only items set to Bank, or Upgrade with Excess: Bank, are ever banked. Auto keeps the Merchant's careful built-in behavior. A limit beside Bank sells new finds over it; what is already banked stays.";
    if (!title.querySelector(".gx-tip")) title.append(make("span", { class: "gx-tip", text: "?" }));
    top.append(gxLine(search, gxTabs([["all", "All"], ["armor", "Armor"], ["weapons", "Weapons"], ["tools", "Tools"], ["stackable", "Stackable"], ["misc", "Misc"]], merchantLootTab, (tab) => { merchantLootTab = tab; renderActive(panel); }, true)), chips);
    main.append(bulk, list);
    content.append(top, main, foot);
    fill(); numbers(); bottom();
  }
  const MERCHANT_PONTY_ALWAYS = ["computer", "supercomputer"];
  function merchantPontyContext() {
    const context = merchantLootContext();
    context.settings.ponty = isObject(context.settings.ponty) ? context.settings.ponty : {};
    context.settings.ponty.items = Array.isArray(context.settings.ponty.items) ? context.settings.ponty.items.filter((name, index, items) => typeof name === "string" && name && items.indexOf(name) === index) : [];
    context.settings.ponty.scanAllServers = context.settings.ponty.scanAllServers === true;
    context.settings.ponty.limits = Array.isArray(context.settings.ponty.limits) ? context.settings.ponty.limits.filter((limit) => isObject(limit) && limit.name) : MERCHANT_PONTY_ALWAYS.map((name) => ({ name, always: true }));
    return context;
  }
  function merchantPontyKnownName(name) { const title = String(name || "").split("@")[1]; return !!(name && gameCatalogItem(name) && (title === undefined || ITEM_TITLES[title])); }
  function merchantPontyAllNames() {
    const names = new Set((Array.isArray(trioGameData.items) ? trioGameData.items : []).map((item) => item?.id || item?.name).filter(Boolean));
    return Array.from(names).sort((left, right) => merchantLootItemLabel(left).localeCompare(merchantLootItemLabel(right)) || left.localeCompare(right));
  }
  function merchantUpgradePercent(value, fallback) {
    let result = Number(value);
    if (!Number.isFinite(result)) return fallback;
    if (result > 0 && result <= 1) result *= 100;
    return Math.max(0, Math.min(100, result));
  }
  let merchantUpgradeTab = "stats";
  let merchantUpgradeAddSearch = "";
  const MERCHANT_EVENT_UPGRADE_PRESETS = {
    halloween: {
      label: "Halloween Event",
      items: {
        skullamulet: 3, spookyamulet: 3, jacko: 3, lantern: 3, bfangamulet: 3,
        phelmet: 7, broom: 7,
        daggerofthedead: 7, bowofthedead: 7, spearofthedead: 7, swordofthedead: 7,
        staffofthedead: 7, maceofthedead: 7, pmaceofthedead: 7,
      },
    },
    holiday: {
      label: "Holiday / Winter",
      items: {
        frostbow: 7, froststaff: 7, candycanesword: 7, ornamentstaff: 7,
        merry: 7, xmaspants: 7, xmasshoes: 7, xmassweater: 7, xmasbow: 7,
        warmscarf: 3, rednose: 3,
      },
    },
  };
  const MERCHANT_CHEAP_ITEMS = ["ringsj", "hpbelt"];
  const MERCHANT_OFFERINGS = [["offeringp", "Primling"], ["offering", "Primordial Essence"], ["offeringx", "Primordial X"]];
  const MERCHANT_UPGRADE_POLICY_DEFAULTS = {
    allowRareScroll: false,
    allowRareCompoundScroll: false,
    titledMinChance: 0.99,
    offerings: { offeringp: true, offering: false, offeringx: false },
    upgradeMinScroll: { 5: 2 },
    compoundMinScroll: {},
    scrollMin: 1,
    scrollBuy: 10,
    scrollBudget: 5000000,
    goldWithdraw: 5000000,
    keepFreeSlots: 3,
    slotMode: "calibration",
  };
  function merchantItemMeta(itemId) {
    const list = Array.isArray(trioGameData.items) ? trioGameData.items : [];
    const found = list.find((item) => String(item?.id || "") === String(itemId));
    const def = isObject(found?.definition) ? found.definition : found;
    if (!def) return null;
    const isUpgrade = Boolean(found?.upgrade || def?.upgrade);
    const isCompound = Boolean(found?.compound || def?.compound);
    if (!isUpgrade && !isCompound) return null;
    const grades = Array.isArray(def.grades) ? def.grades : [];
    const gradeAtZero = grades.length >= 2 && 0 >= Number(grades[1]) ? 2 : (grades.length >= 1 && 0 >= Number(grades[0]) ? 1 : 0);
    return {
      id: String(itemId),
      name: String(def.name || found?.name || itemId),
      type: String(def.type || found?.type || ""),
      skin: String(def.skin || found?.skin || itemId),
      kind: isUpgrade ? "upgrade" : "compound",
      gradeAtZero,
      grades: grades.map(Number),
      g: Number(def.g) || 0,
    };
  }
  function merchantUpgradeSmallIcon(skin, size = 22) {
    const iconEl = gameIcon(skin, "pi-upg-item-icon");
    Object.assign(iconEl.style, {
      width: size + "px", height: size + "px", minWidth: size + "px", minHeight: size + "px",
      overflow: "hidden", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: "0",
    });
    const inner = iconEl.firstElementChild;
    if (inner) {
      Object.assign(inner.style, {
        transform: `scale(${(size / 42).toFixed(2)})`, transformOrigin: "center center",
        flexShrink: "0", background: "transparent", border: "none", boxShadow: "none", margin: "0",
      });
      inner.querySelectorAll("div").forEach((el) => { el.style.border = "none"; el.style.backgroundColor = "transparent"; });
    }
    return iconEl;
  }
  /** Shiny, Lucky and the like. Items found in the cave and old ones carry a mark as well, but are nothing special. */
  function pieceTitle(item) { const id = item.p || item.property; return typeof id === "string" && id && id !== "legacy" && id !== "cavefound" ? id : ""; }
  function merchantUpgradeOwnedCounts() {
    const counts = new Map();
    const bump = (item, loc) => {
      if (!item || !item.name || item.l) return;
      const cur = counts.get(item.name) || { bag: 0, bank: 0, items: [] };
      const qty = Math.max(1, Number(item.q || 1));
      cur[loc] += qty;
      cur.items.push({ name: item.name, level: Number(item.level) || 0, loc, q: qty, title: pieceTitle(item) });
      counts.set(item.name, cur);
    };
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value;
    const saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot")?.value || {};
    if (Array.isArray(bank?.tabs)) {
      bank.tabs.forEach((tab) => bankTabSlots(tab).forEach((item) => bump(item, "bank")));
    } else {
      Object.keys(saved).filter((key) => /^items\d+$/.test(key) && Array.isArray(saved[key])).forEach((key) => saved[key].forEach((item) => bump(item, "bank")));
    }
    Array.from(new Set([MERCHANT_NAME, ...TEAM.map((member) => member.name)])).forEach((name) => {
      (characterStateFor(name)?.inventory?.slots || []).forEach((item) => bump(item, "bag"));
    });
    return counts;
  }
  function merchantUpgradeScrollMapToText(obj) {
    if (!isObject(obj)) return "";
    return Object.entries(obj)
      .filter(([k, v]) => /^\d+$/.test(k) && Number.isFinite(Number(v)))
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([k, v]) => k + ":" + Number(v))
      .join(", ");
  }
  function merchantUpgradeTextToScrollMap(text) {
    const out = {};
    String(text || "").split(/[,\s]+/).filter(Boolean).forEach((pair) => {
      const [lvStr, grStr] = pair.split(":");
      const lv = Math.floor(Number(lvStr)), gr = Math.floor(Number(grStr));
      if (Number.isFinite(lv) && lv >= 0 && lv <= 12 && Number.isFinite(gr) && gr >= 0 && gr <= 2) out[lv] = gr;
    });
    return out;
  }
  function merchantUpgradeDraftRules(context) {
    if (merchantUpgradeDraft === null) {
      const savedPolicy = isObject(context.settings.production?.policy) ? context.settings.production.policy : {};
      merchantUpgradeDraft = {
        upgrade: (context.settings.production.upgradeRules || []).filter(isObject).map(clone),
        compound: (context.settings.production.compoundRules || []).filter(isObject).map(clone),
        smart: Boolean(context.settings.production.smartUpgrades),
        policy: {
          ...clone(MERCHANT_UPGRADE_POLICY_DEFAULTS),
          ...clone(savedPolicy),
          upgradeMinScroll: isObject(savedPolicy.upgradeMinScroll) ? clone(savedPolicy.upgradeMinScroll) : clone(MERCHANT_UPGRADE_POLICY_DEFAULTS.upgradeMinScroll),
          compoundMinScroll: isObject(savedPolicy.compoundMinScroll) ? clone(savedPolicy.compoundMinScroll) : {},
          offerings: { ...MERCHANT_UPGRADE_POLICY_DEFAULTS.offerings, ...(isObject(savedPolicy.offerings) ? savedPolicy.offerings : {}) },
        },
      };
    }
    return merchantUpgradeDraft;
  }
  function merchantUpgradeAddItem(draft, kind, itemId, maxLevel, settings) {
    if (!itemId || merchantNeverSellName(settings, itemId)) return false;
    const list = draft[kind];
    if (!list || list.some((r) => String(r?.name) === String(itemId))) return false;
    list.push({
      name: String(itemId),
      maxLevel: Math.max(1, Math.min(12, Number(maxLevel) || (kind === "compound" ? 3 : 7))),
      minChance: kind === "compound" ? 0.4 : 0.6,
      higherScrollAt: 0,
    });
    settingsDirty = true;
    return true;
  }
  /** Same rule as craftRuleIsAuto in MerchantCraftLedger.58.js: rules without own scroll or offering settings are on Auto. */
  const merchantUpgradeIsAuto = (rule) => rule?.auto === undefined ? !rule?.offering && !(Number(rule?.higherScrollAt) > 0) : Boolean(rule.auto);
  const MERCHANT_CRAFT_CHANCES = {
    upgrade: [[100, 98, 95, 70, 60, 40, 25, 15, 7, 2.4, 14, 11], [100, 97, 94, 68, 58, 38, 24, 14, 6.6, 1.8, 13, 10], [97, 94, 92, 64, 52, 32, 23.2, 13, 6.2, 1.5, 12, 9]],
    compound: [[99, 75, 40, 25, 20, 10, 8, 5, 5, 5], [90, 70, 40, 20, 15, 8, 5, 5, 5, 3], [80, 60, 32, 16, 10, 5, 3, 3, 3, 2]],
  };
  /** Where a rule stops short of its target because the next step is under its minimum chance: [level, chance] or null. */
  function merchantUpgradeStopsAt(kind, rule, gradeAtZero) {
    const row = MERCHANT_CRAFT_CHANCES[kind][Math.min(2, gradeAtZero || 0)], minimum = Number(rule?.minChance ?? 1) * 100;
    const level = row.findIndex((chance) => chance < minimum - 0.01);
    return level === -1 || level >= Number(rule?.maxLevel) ? null : [level, row[level]];
  }
  function upgradeCountLine(id, counts, rare = false) {
    const line = make("div", { style: { fontSize: "9px", color: rare ? "#fbbf24" : "var(--gx-lime)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } });
    line.dataset.upgradeItem = id;
    line.updateCount = current => {
      const owned = current.get(id);
      const parts = [];
      if (owned && (owned.bag || owned.bank)) parts.push(owned.bag + " bag · " + owned.bank + " bank");
      if (rare) parts.push("⚠ Rare @ +0");
      const text = parts.join(" · ");
      if (line.textContent !== text) line.textContent = text;
    };
    line.updateCount(counts);
    return line;
  }

  /** Keep the scroll containers, focused fields and pending input alive on the three-second poll. */
  function refreshUpgradeCounts(panel) {
    const rules = panel.querySelector(".m3-upgrade-rules");
    if (!rules) return false;
    const counts = merchantUpgradeOwnedCounts();
    panel.querySelectorAll("[data-upgrade-item]").forEach(line => line.updateCount(counts));
    return true;
  }

  function merchantUpgradeRuleRow(kind, rule, index, ownedCounts, panel) {
    const itemId = String(rule?.name || "");
    const meta = merchantItemMeta(itemId);
    const row = make("div", { class: "m3-production-row", "data-kind": kind, "data-index": String(index) });
    Object.assign(row.style, { gridTemplateColumns: "minmax(140px,1.5fr) 58px 58px 72px 150px 34px", alignItems: "center", gap: "6px" });
    const nameWrap = make("div", { style: { display: "flex", alignItems: "center", gap: "6px", minWidth: "0" }, title: itemId });
    nameWrap.append(merchantUpgradeSmallIcon(meta?.skin || itemId, 22));
    const textWrap = make("div", { style: { minWidth: "0", flex: "1" } });
    const labelLine = make("div", { text: merchantLootItemLabel(itemId), style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", fontWeight: "600", fontSize: "11px" } });
    textWrap.append(labelLine, upgradeCountLine(itemId, ownedCounts, meta?.gradeAtZero >= 2));
    const stopLine = make("div", { style: { fontSize: "9px", color: "#fbbf24" }, title: "He never tries a step below Min %. Lower Min % to let him try, or pick a primling for this item. A failed step destroys the item." });
    const showStop = () => {
      const current = merchantUpgradeDraft?.[kind]?.[index] || rule, stop = merchantUpgradeStopsAt(kind, current, meta?.gradeAtZero);
      const rareAt = meta?.grades?.[1], rareOff = !merchantUpgradeDraft?.policy?.[kind === "compound" ? "allowRareCompoundScroll" : "allowRareScroll"];
      const primling = current.offering || (meta?.gradeAtZero >= 2 && merchantUpgradeIsAuto(current));
      stopLine.textContent = rareOff && rareAt < Number(current.maxLevel) && (!stop || rareAt <= stop[0]) ? `Stops at +${rareAt}: needs a Rare scroll (not allowed)`
        : MERCHANT_CHEAP_ITEMS.includes(itemId) && !(Number(current.higherScrollAt) > 0) ? "Cheap item: Min % is ignored"
        : !stop ? "" : primling ? `From +${stop[0]} (${stop[1]}%): only if the primling reaches Min %` : `Stops at +${stop[0]}: next step ${stop[1]}% is under Min %`;
    };
    textWrap.append(stopLine);
    showStop();
    nameWrap.append(textWrap);

    const level = make("input", { class: "m3-production-level", type: "number", min: "1", max: "12", step: "1", value: String(Math.max(1, Number(rule?.maxLevel) || (kind === "compound" ? 3 : 7))), title: "Target level" });
    const chance = make("input", { class: "m3-production-chance", type: "number", min: "0", max: "100", step: "1", value: String(merchantUpgradePercent(rule?.minChance, kind === "compound" ? 40 : 60)), title: "Minimum chance percent" });
    const scroll = make("input", { class: "m3-production-scroll", type: "number", min: "0", max: "100", step: "1", value: String(merchantUpgradePercent(rule?.higherScrollAt, 0)), title: "Use higher scroll below this chance (not used on Auto)" });
    const offering = make("select", { class: "m3-production-offering", title: "Offering" });
    [["auto", "Auto"], ["", "None"], ...MERCHANT_OFFERINGS].forEach(([value, label]) => offering.append(make("option", { value, text: label })));
    offering.title = "Auto: normal scrolls for the first three steps, then High, and Rare where needed. No primling, except on rare items such as Shield M. Pick a primling to use it on this item, on steps under 90%. They come from the bag or bank and are never bought.";
    offering.value = merchantUpgradeIsAuto(rule) ? "auto" : String(rule?.offering || "");
    scroll.disabled = offering.value === "auto";
    const remove = make("button", { type: "button", class: "m3-production-remove", text: "✕", title: "Remove rule" });
    Object.assign(remove.style, { padding: "4px 6px", fontSize: "11px" });
    const update = () => {
      const current = merchantUpgradeDraft?.[kind]?.[index];
      if (!current) return;
      current.maxLevel = Math.max(1, Math.min(12, Number(level.value) || (kind === "compound" ? 3 : 7)));
      current.minChance = merchantUpgradePercent(chance.value, kind === "compound" ? 40 : 60) / 100;
      current.higherScrollAt = merchantUpgradePercent(scroll.value, 0);
      current.auto = offering.value === "auto";
      scroll.disabled = current.auto;
      if (offering.value && !current.auto) current.offering = offering.value;
      else delete current.offering;
      showStop();
      settingsDirty = true;
    };
    [level, chance, scroll, offering].forEach((input) => { input.addEventListener("input", update); input.addEventListener("change", update); });
    remove.addEventListener("click", () => { if (merchantUpgradeDraft?.[kind]) merchantUpgradeDraft[kind].splice(index, 1); settingsDirty = true; renderActive(panel); });
    row.append(nameWrap, level, chance, scroll, offering, remove);
    return row;
  }
  function merchantUpgradeHeader() {
    const head = make("div", { class: "m3-production-head" },
      make("span", { text: "Item" }), make("span", { text: "Target +" }), make("span", { text: "Min %" }),
      make("span", { text: "Hi-scroll %" }), make("span", { text: "Offering" }), make("span", { text: "" }));
    Object.assign(head.style, { gridTemplateColumns: "minmax(140px,1.5fr) 58px 58px 72px 150px 34px", gap: "6px" });
    return head;
  }
  function merchantUpgradeSection(kind, draft, ownedCounts, panel) {
    const title = (kind === "compound" ? "Compounds (3× merge)" : "Upgrades") + " (" + draft[kind].length + ")";
    const sectionNode = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: title }));
    if (draft[kind].length > 1) {
      const all = make("input", { type: "number", min: "0", max: "100", step: "1", placeholder: "%", style: { width: "56px" } });
      const set = themedButton("SET MIN % FOR ALL", () => {
        if (all.value === "") return;
        draft[kind].forEach((rule) => { rule.minChance = merchantUpgradePercent(all.value, 60) / 100; });
        settingsDirty = true;
        renderActive(panel);
        statusNode(panel, "Min % changed for all " + (kind === "compound" ? "compounds" : "upgrades") + ". Click Apply and Save to keep.");
      });
      set.style.padding = "3px 8px";
      sectionNode.append(make("div", { class: "m3-production-row", style: { display: "flex", alignItems: "center", gap: "6px", borderTop: "0" } }, all, set));
    }
    sectionNode.append(merchantUpgradeHeader());
    const sorted = draft[kind].map((rule, index) => ({ rule, index }))
      .sort((a, b) => merchantLootItemLabel(a.rule?.name || "").localeCompare(merchantLootItemLabel(b.rule?.name || "")));
    if (!sorted.length) sectionNode.append(make("div", { class: "m3-production-empty", text: kind === "compound" ? "No compound rules configured." : "No upgrade rules configured." }));
    sorted.forEach(({ rule, index }) => sectionNode.append(merchantUpgradeRuleRow(kind, rule, index, ownedCounts, panel)));
    return sectionNode;
  }
  function merchantUpgradeSaveRule(kind, rule, settings) {
    const defaultLevel = kind === "compound" ? 3 : 7;
    const defaultChance = kind === "compound" ? 40 : 60;
    const name = String(rule?.name || "").trim();
    if (!name || merchantNeverSellName(settings, name)) return null;
    const saved = {
      name,
      maxLevel: Math.max(1, Math.min(12, Number(rule?.maxLevel) || defaultLevel)),
      minChance: merchantUpgradePercent(rule?.minChance, defaultChance) / 100,
      higherScrollAt: merchantUpgradePercent(rule?.higherScrollAt, 0),
    };
    saved.auto = merchantUpgradeIsAuto(rule);
    if (!saved.auto && MERCHANT_OFFERINGS.some(([id]) => id === rule?.offering)) saved.offering = rule.offering;
    return saved;
  }
  async function merchantUpgradePersist(context, draft) {
    const settings = context.settings;
    settings.production.upgradeRules = draft.upgrade.map((rule) => merchantUpgradeSaveRule("upgrade", rule, settings)).filter(Boolean);
    settings.production.compoundRules = draft.compound.map((rule) => merchantUpgradeSaveRule("compound", rule, settings)).filter(Boolean);
    settings.production.smartUpgrades = Boolean(draft.smart);
    settings.production.policy = {
      allowRareScroll: Boolean(draft.policy?.allowRareScroll),
      allowRareCompoundScroll: Boolean(draft.policy?.allowRareCompoundScroll),
      titledMinChance: Math.max(0, Math.min(1, number(draft.policy?.titledMinChance ?? 0.99))),
      offerings: Object.fromEntries(MERCHANT_OFFERINGS.map(([id]) => [id, Boolean(draft.policy?.offerings?.[id])])),
      upgradeMinScroll: isObject(draft.policy?.upgradeMinScroll) ? clone(draft.policy.upgradeMinScroll) : {},
      compoundMinScroll: isObject(draft.policy?.compoundMinScroll) ? clone(draft.policy.compoundMinScroll) : {},
      scrollMin: Math.max(0, Math.floor(Number(draft.policy?.scrollMin) || 0)),
      scrollBuy: Math.max(1, Math.min(999, Math.floor(Number(draft.policy?.scrollBuy) || 10))),
      scrollBudget: Math.max(0, Math.floor(Number(draft.policy?.scrollBudget) || 0)),
      goldWithdraw: Math.max(0, Math.floor(Number(draft.policy?.goldWithdraw) || 0)),
      keepFreeSlots: Math.max(0, Math.min(20, Math.floor(Number(draft.policy?.keepFreeSlots) || 0))),
      slotMode: draft.policy?.slotMode === "off" ? "off" : "calibration",
    };
    const next = { ...context.wrapper, version: context.wrapper.version || 1, updatedAt: Date.now(), settings };
    await writeEntries({ [MERCHANT_SETTINGS_KEY]: next });
  }
  let merchantUpgradeSelectedRunId = "__all__";
  /** These names have no dots, so entry() leaves them out. */
  function merchantUpgraderEntry(key) { return parseJson(activeSnapshot?.entries?.[key]) || null; }
  function merchantReadUpgraderStats() {
    const key = "event_upgrader_stats_v1_" + MERCHANT_NAME;
    let s = merchantUpgraderEntry(key);
    if (!s) {
      try { s = JSON.parse(window.localStorage.getItem(key) || "null"); } catch (_) { s = null; }
    }
    return isObject(s) && (isObject(s.byItem) || typeof s.attempts === "number") ? s : null;
  }
  function merchantReadUpgraderRuns() {
    const key = "event_upgrader_runs_v1_" + MERCHANT_NAME;
    let v = merchantUpgraderEntry(key);
    if (!v) {
      try { v = JSON.parse(window.localStorage.getItem(key) || "null"); } catch (_) { v = null; }
    }
    if (!isObject(v)) return { runs: [], active: null };
    return {
      runs: Array.isArray(v.runs) ? v.runs.filter((run) => isObject(run) && Number(run.attempts) > 0) : [],
      active: isObject(v.active) ? v.active : null,
    };
  }
  const UPGRADE_GOAL_REQUEST_KEY = MERCHANT_NAME + ".UpgradeGoal.request";
  const UPGRADE_GOAL_STATUS_KEY = MERCHANT_NAME + ".UpgradeGoal.status";
  const upgradeGoalState = { source: "bank", search: "", name: "", level: 7, count: 1, maxGold: null };
  function upgradeGoalSignature() { return JSON.stringify([entry(UPGRADE_GOAL_STATUS_KEY)?.value, entry(UPGRADE_GOAL_REQUEST_KEY)?.value]); }
  function upgradeGoalItem(id) {
    const found = (Array.isArray(trioGameData.items) ? trioGameData.items : []).find((item) => String(item?.id) === id);
    return isObject(found?.definition) ? found.definition : found;
  }
  /** What the town vendors sell and an upgrade scroll can improve from +0 with normal scrolls. */
  function upgradeGoalChoices() {
    return Object.entries(isObject(trioGameData.vendorPrices) ? trioGameData.vendorPrices : {}).filter(([id]) => {
      const meta = merchantItemMeta(id);
      return meta && meta.kind === "upgrade" && meta.gradeAtZero === 0;
    }).map(([id, price]) => ({ id, price, label: merchantLootItemLabel(id) })).sort((a, b) => a.label.localeCompare(b.label));
  }
  /** Plain pieces in the bank that can still go up with Rare scrolls at most: [{ id, name, from, stock, top, label }]. Locked, titled and stat-scrolled ones are left out. */
  function upgradeGoalBanked() {
    const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value, found = new Map();
    (Array.isArray(bank?.tabs) ? bank.tabs : []).forEach((tab) => bankTabSlots(tab).forEach((item) => {
      if (!item?.name || item.locked || item.bound || item.metadata?.p || item.metadata?.stat_type || item.p || item.stat_type) return;
      const meta = merchantItemMeta(item.name), from = Number(item.level) || 0, top = Math.min(12, Number(meta?.grades?.[2]) || 0);
      if (meta?.kind !== "upgrade" || from >= top) return;
      const id = item.name + "+" + from, known = found.get(id);
      if (known) known.stock++;
      else found.set(id, { id, name: item.name, from, stock: 1, top, label: merchantLootItemLabel(item.name) + " +" + from });
    }));
    return [...found.values()].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }
  /** What one piece from the bank goes through: the chance to arrive and the average gold for scrolls, with the scrolls the Merchant picks. */
  function upgradeGoalBankEstimate(choice, goal) {
    const meta = merchantItemMeta(choice.name), row = MERCHANT_CRAFT_CHANCES.upgrade[meta.gradeAtZero], price = (index) => Number(upgradeGoalItem("scroll" + index)?.g) || [1000, 40000, 1600000][index];
    let worth = meta.g || 1, arrive = 1, gold = 0;
    const steps = [];
    for (let level = choice.from; level < goal; level++) {
      const grade = level >= meta.grades[1] ? 2 : level >= meta.grades[0] ? 1 : 0;
      const best = [0, 1, 2].filter((index) => index >= grade && (index < 2 || grade === 2)).map((index) => {
        const chance = Math.min(1, row[level] / 100 * (index > grade ? 1.2 : 1) + (index > grade ? 0.01 : 0));
        return { index, chance, worth: (worth + price(index)) / chance };
      }).sort((a, b) => a.worth - b.worth)[0];
      gold += arrive * price(best.index); arrive *= best.chance; worth = best.worth;
      steps.push({ to: level + 1, scroll: ["Normal", "High", "Rare"][best.index], chance: best.chance });
    }
    return { arrive, gold, steps };
  }
  /** Average number of pieces and gold for one finished piece, with the cheapest scroll at every step, as the Merchant does it. */
  function upgradeGoalEstimate(price, goal, grades) {
    const scrolls = [["Normal", Number(upgradeGoalItem("scroll0")?.g) || 1000], ["High", Number(upgradeGoalItem("scroll1")?.g) || 40000]];
    let gold = price, pieces = 1;
    const used = [];
    for (let level = 0; level < goal; level++) {
      const grade = level >= grades[1] ? 2 : level >= grades[0] ? 1 : 0;
      const best = scrolls.map(([name, cost], index) => {
        const chance = Math.min(1, MERCHANT_CRAFT_CHANCES.upgrade[0][level] / 100 * (index > grade ? 1.2 : 1) + (index > grade ? 0.01 : 0));
        return { name, chance, gold: (gold + cost) / chance, fits: index >= grade };
      }).filter((option) => option.fits).sort((a, b) => a.gold - b.gold)[0];
      if (!best) return null;
      gold = best.gold; pieces /= best.chance; used.push(best);
    }
    return { gold, pieces, used };
  }
  async function upgradeGoalSend(panel, request) {
    try {
      await writeEntries({ [UPGRADE_GOAL_REQUEST_KEY]: { id: "goal:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), source: "CaracAL+", requestedAt: Date.now(), ...request } });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      statusNode(panel, request.op === "stop" ? "Told the Merchant to stop." : "Sent to the Merchant. He starts when his current job is done.");
    } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
  }
  function upgradeGoalRender(body, panel, settings) {
    const state = upgradeGoalState, banked = state.source === "bank", choices = banked ? upgradeGoalBanked() : upgradeGoalChoices();
    const field = { padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" };
    const status = entry(UPGRADE_GOAL_STATUS_KEY)?.value, request = entry(UPGRADE_GOAL_REQUEST_KEY)?.value;
    const running = isObject(status) && !status.finishedAt;
    const waiting = isObject(request) && request.op === "start" && request.id !== status?.id && Date.now() - Number(request.requestedAt) < 600000;
    if (running || waiting || isObject(status)) {
      const box = make("div", { style: { flexShrink: "0", marginBottom: "10px", padding: "8px 10px", borderRadius: "6px", border: "1px solid " + (running || waiting ? "var(--gx-lime)" : "var(--gx-edge)"), background: "var(--gx-card)", fontSize: "11px" } });
      box.append(make("div", { text: waiting && !running ? "Waiting for the Merchant to pick this up..." : running ? status.step || "Working..." : (status.message || "Finished.") + " (" + new Date(Number(status.finishedAt)).toLocaleTimeString() + ")", style: { color: "var(--gx-lime)", fontWeight: "700" } }));
      if (running) box.append(make("div", { style: { marginTop: "4px", color: "var(--gx-text)" },
        text: merchantLootItemLabel(status.name) + " +" + status.level + " · done " + status.done + "/" + status.count + " · best so far +" + status.best + " · " + status.bought + (status.banked ? " taken, " : " bought, ") + status.lost + " lost · " + formatNumber(status.spent) + (status.maxGold ? " of " + formatNumber(status.maxGold) : "") + " gold" }));
      body.append(box);
    }
    body.append(make("div", { style: { display: "flex", gap: "6px", marginBottom: "8px", flexShrink: "0" } }, ...[["bank", "From the bank"], ["vendor", "Buy from a vendor"]].map(([source, label]) =>
      themedButton(label, () => { if (state.source !== source) Object.assign(state, { source, name: "", search: "", count: 1, maxGold: null, level: 7 }); renderActive(panel); }, state.source === source ? "primary" : "normal"))));
    if (!choices.length) {
      body.append(make("div", { class: "m3-production-empty", text: banked ? "Nothing in the bank can be upgraded." : "The vendor list is not available yet. Reload this page in a moment." }));
      return;
    }
    if (!choices.some((choice) => choice.id === state.name)) state.name = "";

    const search = make("input", { type: "text", value: state.search, placeholder: banked ? "Search the bank..." : "Search vendor items...", style: { ...field, width: "100%", boxSizing: "border-box", marginBottom: "8px", flexShrink: "0" } });
    const grid = make("div", { class: "m3-goal-items", style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))", gap: "6px", marginBottom: "10px" } });
    const form = make("div", { class: "m3-goal-form" });
    const fill = () => {
      const query = state.search.trim().toLowerCase();
      grid.replaceChildren(...choices.filter((choice) => !query || (choice.id + " " + choice.label).toLowerCase().includes(query)).map((choice) => {
        const on = choice.id === state.name;
        const card = make("button", { type: "button", style: { display: "flex", alignItems: "center", gap: "8px", padding: "6px 8px", borderRadius: "5px", cursor: "pointer", textAlign: "left", color: "var(--gx-text)", background: on ? "var(--gx-tint)" : "var(--gx-card)", border: "1px solid " + (on ? "var(--gx-lime)" : "var(--gx-edge)") } },
          merchantUpgradeSmallIcon(merchantItemMeta(choice.name || choice.id)?.skin || choice.name || choice.id, 26),
          make("span", {}, make("div", { text: choice.label, style: { fontSize: "11px", fontWeight: "600" } }), make("div", { text: banked ? choice.stock + " in the bank" : formatNumber(choice.price) + " gold", style: { fontSize: "10px", color: "#ffd98a" } })));
        card.addEventListener("click", () => { state.name = choice.id; state.maxGold = null; if (banked) { state.count = 1; state.level = Math.min(choice.top, choice.from + 1); } fill(); show(); });
        return card;
      }));
    };
    const show = () => {
      const choice = choices.find((entry) => entry.id === state.name);
      if (!choice) { form.replaceChildren(make("div", { class: "pi-sub", text: banked ? "Pick an item. The Merchant takes it out of the bank, upgrades it and puts the result back. Locked, titled and stat-scrolled pieces are not listed." : "Pick an item. The Merchant buys it, upgrades until one reaches your goal, and puts that one in the bank." })); return; }
      const estimate = banked ? upgradeGoalBankEstimate(choice, state.level) : upgradeGoalEstimate(choice.price, state.level, upgradeGoalItem(choice.id)?.grades || [7, 9]);
      const most = banked ? Math.min(20, choice.stock) : 20;
      const total = estimate.gold * state.count, cap = state.maxGold === null ? Math.ceil(total * 3 / 10000) * 10000 : state.maxGold;
      const level = make("select", { style: field }, ...Array.from({ length: banked ? choice.top - choice.from : 9 }, (_, i) => (banked ? choice.from : 0) + i + 1).map((to) => make("option", { value: String(to), text: "+" + to, selected: state.level === to })));
      level.value = String(state.level);
      level.addEventListener("change", () => { state.level = Number(level.value); state.maxGold = null; show(); });
      const count = make("input", { type: "number", min: "1", max: String(most), value: state.count, style: { ...field, width: "56px" } });
      count.addEventListener("change", () => { state.count = Math.max(1, Math.min(most, Math.floor(Number(count.value)) || 1)); state.maxGold = null; show(); });
      const limit = make("input", { type: "number", min: "0", step: "10000", value: cap || "", placeholder: "no limit", style: { ...field, width: "120px" } });
      limit.addEventListener("change", () => { state.maxGold = Math.max(0, Math.floor(Number(limit.value)) || 0); });
      const label = (text, control) => make("label", { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "var(--gx-text)" } }, make("span", { text }), control);
      const high = banked ? -1 : estimate.used.findIndex((step) => step.name === "High"), rule = (settings.production?.upgradeRules || []).find((entry) => entry?.name === (choice.name || choice.id));
      const percent = (chance) => (chance >= 0.1 ? Math.round(chance * 100) : Math.round(chance * 1000) / 10) + "%";
      const lines = banked ? ["Chance for a piece to arrive at +" + state.level + ": " + percent(estimate.arrive) + ". A piece that fails is destroyed." + (state.count > 1 ? " On average " + (Math.round(estimate.arrive * state.count * 10) / 10) + " of " + state.count + " make it." : ""),
        "Steps: " + estimate.steps.map((step) => "+" + step.to + " " + step.scroll + " " + percent(step.chance)).join(" · ") + ". Scrolls: about " + formatNumber(Math.round(total)) + " gold, those in your bank are used first."] : ["On average " + formatNumber(Math.ceil(estimate.pieces * state.count)) + " bought and " + formatNumber(Math.round(total)) + " gold" + (state.count > 1 ? " for all " + state.count : "") + ". Luck decides, so it can be much more or much less.",
        high < 0 ? "Uses Normal Upgrade Scrolls all the way, from your bank first." : "Uses High Upgrade Scrolls from +" + high + " on, from your bank first. Rare scrolls are never used here."];
      if (rule && Number(rule.maxLevel) > state.level) lines.push("Careful: your Rules list takes " + choice.label + " up to +" + rule.maxLevel + ", so the Merchant would upgrade the finished one further.");
      form.replaceChildren(
        make("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px", marginBottom: "8px" } },
          make("strong", { text: choice.label, style: { color: "#ffd98a" } }), label("Goal", level), label("How many", count), label("Stop after spending", limit)),
        ...lines.map((text, index) => make("div", { text, style: { fontSize: "11px", color: index === 2 ? "#fbbf24" : "var(--gx-dim)", marginBottom: "3px" } })),
        make("div", { style: { display: "flex", gap: "8px", marginTop: "8px" } },
          ...(running ? [themedButton("STOP", () => void upgradeGoalSend(panel, { op: "stop" }), "danger")] : []),
          ...(running ? [] : [themedButton("🔨 START", () => void upgradeGoalSend(panel, { op: "start", name: choice.name || choice.id, ...(banked ? { banked: true, from: choice.from } : {}), level: state.level, count: state.count, maxGold: Math.max(0, Math.floor(Number(limit.value)) || 0) }), "primary")])));
    };
    if (running && !state.name && !banked) state.name = status.name;
    search.addEventListener("input", () => { state.search = search.value; fill(); });
    fill();
    show();
    form.style.flexShrink = "0";
    form.style.marginBottom = "10px";
    body.append(search, form, grid);
  }
  let merchantLabTab = "queue", merchantGoalTab = "rules";
  const merchantLabPick = { queue: "", compound: "" }, merchantLabGold = { at: 0, spent: null };
  const LAB_GOLD = ["Upgrade Scrolls", "Compound Scrolls", "Stat Scrolls", "Offerings", "Upgrade Goal", "Lucky Slot Search"];
  /** What the Merchant spent on upgrades since midnight, from the ledger of the server. */
  function labReadGold(panel) {
    if (Date.now() - merchantLabGold.at < 60000) return;
    merchantLabGold.at = Date.now();
    fetch("/pi-monitor/stats?ledger=" + new Date().setHours(0, 0, 0, 0), { cache: "no-store", credentials: "same-origin" }).then((response) => response.json()).then((payload) => {
      if (!payload.ok) return;
      merchantLabGold.spent = LAB_GOLD.reduce((sum, name) => sum + number(payload.spending?.[name]), 0);
      if (panel.isConnected && !settingsDirty) renderActive(panel);
    }).catch(() => { });
  }
  /** The next step of an item the way the Merchant does it: his scroll, the offering, the chance, and what holds it up. Follows craftRuleFor in MerchantCraftLedger.58.js. */
  function labStep(kind, id, level, rule, policy, stock, title = "") {
    const meta = merchantItemMeta(id), grade = meta.grades.filter((from) => level >= from).length, base = MERCHANT_CRAFT_CHANCES[kind][meta.gradeAtZero][level] || 0;
    const auto = merchantUpgradeIsAuto(rule), cheap = !title && MERCHANT_CHEAP_ITEMS.includes(id) && auto, minimum = cheap ? 0 : Math.max(number(rule.minChance ?? 1), title ? number(policy.titledMinChance ?? 0.99) : 0) * 100, rareOk = policy[kind === "compound" ? "allowRareCompoundScroll" : "allowRareScroll"];
    const offering = rule.offering && !auto ? rule.offering : meta.gradeAtZero >= 2 ? MERCHANT_OFFERINGS.map(([name]) => name).find((name) => policy.offerings[name] && stock(name)) || "offeringp" : "", chance = (scroll) => Math.min(100, scroll > grade ? base * 1.2 + 1 : base);
    let scroll = Math.max(grade, cheap && level >= 2 ? (level >= 3 && kind === "compound" && rareOk && stock("cscroll2") ? 2 : 1) : auto || offering ? (level >= 3 ? 1 : 0) : chance(grade) < number(rule.higherScrollAt) * 100 ? grade + 1 : grade);
    while (auto && scroll < 2 && chance(scroll) < minimum && (scroll + 1 < 2 || rareOk)) scroll += 1;
    const use = offering && chance(scroll) < 90 ? offering : "", prefix = kind === "compound" ? "cscroll" : "scroll";
    const hold = grade > 2 ? "NEEDS T" + grade : scroll === 2 && grade === 2 && !rareOk ? "T2 IS OFF" : chance(scroll) < minimum - 0.01 && !use ? "UNDER MIN %" : scroll === 2 && !stock(prefix + 2) ? "NEED T2" : "";
    return { scroll, item: prefix + scroll, offering: use, chance: chance(scroll), hold, minimum };
  }
  function labStock() {
    const stock = lootStock();
    return (name) => (stock.get(name)?.bank || 0) + (stock.get(name)?.bag || 0);
  }
  /** Everything the rules can still improve, the ready ones first. */
  function labQueue(kind, draft) {
    const stock = labStock(), found = new Map(), rules = new Map(draft[kind].map((rule) => [String(rule.name), rule]));
    merchantUpgradeOwnedCounts().forEach((own, id) => own.items.forEach((item) => {
      const rule = rules.get(id);
      if (!rule || item.level >= number(rule.maxLevel) || !merchantItemMeta(id)) return;
      const key = id + "+" + item.level + (item.title && "+" + item.title), job = found.get(key) || { key, id, title: item.title, level: item.level, rule, kind, bag: 0, bank: 0 };
      job[item.loc] += item.q;
      found.set(key, job);
    }));
    return [...found.values()].map((job) => ({ ...job, count: kind === "compound" ? Math.floor((job.bag + job.bank) / 3) : job.bag + job.bank, step: labStep(kind, job.id, job.level, job.rule, draft.policy, stock, job.title) }))
      .filter((job) => job.count > 0).sort((a, b) => Number(Boolean(a.step.hold)) - Number(Boolean(b.step.hold)) || b.step.chance - a.step.chance || merchantLootItemLabel(a.id).localeCompare(merchantLootItemLabel(b.id)));
  }
  const labActivity = () => { const status = savedRecord(MERCHANT_NAME + ".CaracAL.Dashboard.v2")?.status || publisherEntry(MERCHANT_NAME, "Dashboard.v2")?.value?.status; return isObject(status) ? status.text || status.phase : status; };
  const labSignature = () => JSON.stringify([merchantLabTab, labActivity(), entry("CaracAL.Bank.v2")?.value?.updatedAt, merchantReadUpgraderStats()?.attempts, entry(UPGRADE_GOAL_STATUS_KEY)?.value?.updatedAt, entry(MERCHANT_SETTINGS_KEY)?.value?.updatedAt, characterStateFor(MERCHANT_NAME)?.inventory?.used, Math.floor(Date.now() / 60000)]);
  /** Changes one saved setting at once, without touching what is still being edited in the rules. */
  async function labSave(panel, change, message) {
    try {
      const { wrapper, settings } = merchantLootContext();
      change(settings.production);
      const answer = await merchantLootPersist(wrapper, settings, panel, "upgrade");
      if (!settingsDirty) merchantUpgradeDraft = null;
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      if (answer?.ok) statusNode(panel, message);
    } catch (error) { statusNode(panel, error.message || "That could not be saved.", true); }
  }
  function labToggle(panel, on) {
    if (!on && !window.confirm("Pause all upgrades and compounds? The Merchant goes on with his other work.")) return;
    void labSave(panel, (production) => { production.enabled = on; }, on ? "The Merchant upgrades again." : "Upgrades and compounds are paused.");
  }
  function labHeader(panel, on, activity) {
    const toggle = loginOnly(make("button", { type: "button", class: "gx-pill " + (on ? "green" : "red"), title: on ? "Click to pause upgrades and compounds" : "Click to let the Merchant upgrade again" }, "Auto-Upgrade: ", make("b", { text: on ? "ON" : "OFF" })));
    toggle.addEventListener("click", () => labToggle(panel, !on));
    const doing = make("span", { class: "gx-pill", title: String(activity || ""), style: { maxWidth: "300px" } }, make("i", { class: "t-green" }), make("span", { text: "Merchant: " + (activity || "no report"), style: { overflow: "hidden", textOverflow: "ellipsis" } }));
    gxSide(panel, doing, toggle);
  }
  function labStats(panel) {
    labReadGold(panel);
    const stock = labStock(), stats = merchantReadUpgraderStats(), prefix = merchantLabTab === "compound" ? "cscroll" : "scroll", today = new Date().setHours(0, 0, 0, 0), history = Array.isArray(stats?.history) ? stats.history : [], recent = history.filter((item) => number(item.t) >= today);
    const ok = recent.filter((item) => item.ok).length, essence = stock("offering") + stock("offeringx");
    return make("div", { class: "gx-stats" }, gxStat((prefix === "scroll" ? "Scrolls" : "Compound scrolls") + " T0 / T1 / T2", [0, 1, 2].map((grade) => formatNumber(stock(prefix + grade))).join(" · "), "", "", true),
      gxStat("Offerings stock", make("span", {}, make("span", { class: "t-purple", text: essence + " Primordial" }), ` · ${stock("offeringp")} Primling`), "", "", true),
      gxStat("Success today", recent.length ? `${(ok / recent.length * 100).toFixed(1)}% (${ok} / ${recent.length})` : "none yet", recent.length ? "t-green" : "t-dim", "", true),
      gxStat("Gold spent today", merchantLabGold.spent === null ? "…" : merchantLabGold.spent ? "-" + compact(merchantLabGold.spent) : "0", merchantLabGold.spent ? "t-red" : "", "", true));
  }
  function labQueueRender(main, panel, draft, on) {
    const kind = merchantLabTab === "compound" ? "compound" : "upgrade", jobs = labQueue(kind, draft), goal = entry(UPGRADE_GOAL_STATUS_KEY)?.value, running = isObject(goal) && !goal.finishedAt ? goal : null;
    const history = (merchantReadUpgraderStats()?.history || []).filter((item) => item.k === kind), last = history[history.length - 1], fresh = last && Date.now() - number(last.t) < 90000 ? last : null;
    const busy = (job) => running ? running.name === job.id && kind === "upgrade" : fresh && fresh.n === job.id && (fresh.l === job.level || fresh.ok && fresh.l + 1 === job.level), working = jobs.find(busy), rows = working ? [working, ...jobs.filter((job) => job !== working)] : jobs;
    const chosen = rows.find((job) => job.key === merchantLabPick[merchantLabTab]) || rows[0], tier = (job) => "T" + job.step.scroll, name = (job) => (job.title ? job.title[0].toUpperCase() + job.title.slice(1) + " " : "") + merchantLootItemLabel(job.id);
    const bench = make("section", { class: "gx-card", style: { display: "grid", gap: "11px" } }, make("div", { class: "gx-h", text: "Active workbench" })), list = make("section", { class: "gx-card", style: { display: "grid", gap: "8px" } }, make("div", { class: "gx-h", text: `Queue (${jobs.length} item${jobs.length === 1 ? "" : "s"})` }));
    if (!chosen) bench.append(make("div", { class: "gx-label", text: "Nothing in the bank or the bags is ready for your rules. New finds appear here by themselves." }));
    else {
      const { step, id, level } = chosen, lucky = kind === "upgrade" && draft.policy.slotMode !== "off" && entry(MERCHANT_NAME + ".LuckySlotCalibration.status")?.value?.found ? 2 : 0, chance = Math.min(100, step.chance + lucky);
      const goto = make("span", { class: "gx-pic box to", style: { width: "76px", height: "76px" } }, gxPicture(id, 58), make("b", { text: "+" + (level + 1) }));
      bench.append(make("div", { class: "ul-forge" }, gxPicture(id, 76, { box: true }), make("span", { text: "→" }), goto), make("div", { style: { textAlign: "center" }, text: `${name(chosen)} +${level}${kind === "compound" ? " ×3" : ""}` }));
      bench.append(make("div", { class: "gx-select gx-line", title: "The Merchant picks the scroll by your rules. Rare scrolls are allowed in Goals & Rules." }, gxPicture(step.item, 22), make("span", { class: "t-dim", text: "Scroll:" }), `${["Normal", "High-Grade", "Rare"][step.scroll] || "Legendary"} (${tier(chosen)}) · ${formatNumber(labStock()(step.item))} in stock`));
      const offering = gxSelect([["auto", "Offering: Auto" + (step.offering && merchantUpgradeIsAuto(chosen.rule) ? " (" + merchantLootItemLabel(step.offering) + ")" : "")], ["", "Offering: None"], ...MERCHANT_OFFERINGS.map(([value, label]) => [value, "Offering: " + label])], merchantUpgradeIsAuto(chosen.rule) ? "auto" : chosen.rule.offering || "", (value) => void labSave(panel, (production) => {
        const rule = production[kind + "Rules"].find((item) => item.name === id);
        if (!rule) return;
        rule.auto = value === "auto";
        if (value && value !== "auto") rule.offering = value; else delete rule.offering;
      }, `Offering for ${name(chosen)} saved.`));
      offering.title = "Saved at once for this item";
      const bar = gxBar(chance, "linear-gradient(90deg,#4ade80,var(--gx-lime))");
      bench.append(offering, make("div", {}, make("div", { style: { marginBottom: "6px" } }, make("span", { class: "t-dim", text: "Success chance: " }), make("b", { text: "about " + chance.toFixed(1) + "%" }), lucky ? make("span", { class: "t-green", text: " (+2% lucky slot)" }) : null, step.offering ? make("span", { class: "t-green", text: " + " + merchantLootItemLabel(step.offering) }) : null), bar));
      if (step.hold) bench.append(make("div", { class: "t-gold", text: { "T2 IS OFF": "This step needs a Rare scroll. Allow them in Goals & Rules.", "UNDER MIN %": `Under the ${Math.round(step.minimum)}% you set for ${chosen.title ? "titled items" : "it"}, so the Merchant leaves it.`, "NEED T2": "The Merchant buys the Rare scroll he needs, with gold from the bank." }[step.hold] || "Legendary scrolls are never used." }));
      const banked = kind === "upgrade" && !chosen.title ? upgradeGoalBanked().find((item) => item.name === id && item.from === level && level + 1 <= item.top) : null, once = gxButton("Upgrade Once", () => {
        const cap = Math.ceil(upgradeGoalBankEstimate(banked, level + 1).gold * 3 / 10000) * 10000;
        if (window.confirm(`Upgrade one ${name(chosen)} from +${level} to +${level + 1} now? The chance is about ${chance.toFixed(0)}%, a failure destroys it. Scrolls cost at most ${formatNumber(cap)} gold.`)) void upgradeGoalSend(panel, { op: "start", name: id, banked: true, from: level, level: level + 1, count: 1, maxGold: cap });
      }, "go");
      once.disabled = !banked || Boolean(running) || step.scroll > 2;
      once.title = running ? "The Merchant is busy with: " + (running.step || running.name) : banked ? "One try on a piece from the bank, whatever its Min % is" : "Only plain pieces in the bank";
      const pause = gxButton(on ? "Pause" : "Resume", () => labToggle(panel, !on)), skip = gxButton("Skip", () => { merchantLabPick[merchantLabTab] = rows[(rows.indexOf(chosen) + 1) % rows.length].key; renderActive(panel); });
      skip.title = "Look at the next item";
      if (kind === "compound") bench.append(make("div", { class: "gx-label", text: "The Merchant merges ready sets by himself on his next round." }));
      const buttons = make("div", { style: { display: "grid", gap: "9px", gridTemplateColumns: kind === "upgrade" ? "minmax(0,1.6fr) auto auto" : "1fr 1fr" } }, kind === "upgrade" ? once : null, pause, skip);
      bench.append(buttons);
    }
    rows.slice(0, 60).forEach((job) => {
      const [tone, text] = busy(job) ? ["lime", "UPGRADING"] : !on ? ["", "PAUSED"] : job.step.hold ? ["gold", job.step.hold] : ["blue", "QUEUED"];
      const row = make("button", { type: "button", class: "gx-item" + (job === chosen ? " pick" : "") }, gxPicture(job.id, 36), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: name(job) + (job.count > 1 || kind === "compound" ? ` (x${kind === "compound" ? job.count * 3 : job.count})` : "") }), make("small", { text: `+${job.level} → +${job.level + 1}` })),
        gxLine(job.title ? gxPill("TITLED", "gold") : null, gxPill(`${kind === "compound" ? "Compound " : ""}${tier(job)}${job.step.offering ? " + " + (job.step.offering === "offeringp" ? "Prim." : "Off.") : ""}`, "blue"), gxPill(text, tone)));
      row.addEventListener("click", () => { merchantLabPick[merchantLabTab] = job.key; renderActive(panel); });
      list.append(row);
    });
    history.slice(-6).reverse().forEach((item) => list.append(make("div", { class: "gx-item" }, gxPicture(item.n, 36), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: merchantLootItemLabel(item.n) }), make("small", { text: `+${item.l} → +${item.l + 1} · ${ago(item.t)}` })), gxPill(item.ok ? "DONE · +" + (item.l + 1) : "FAILED", item.ok ? "green" : "red"))));
    main.append(labStats(panel), make("div", { class: "gx-two" }, bench, list));
  }

  function renderMerchantUpgrade(content, panel) {
    const context = merchantLootContext();
    const draft = merchantUpgradeDraftRules(context);
    let ownedCounts = merchantUpgradeOwnedCounts();
    const on = context.settings.production?.enabled !== false, main = make("div", { class: "gx-main" });
    panel._labSeen = labSignature();
    labHeader(panel, on, labActivity());
    content.append(make("div", { class: "gx-top" }, gxTabs([["queue", `Upgrade Queue (${labQueue("upgrade", draft).length})`], ["compound", `Compound Queue (${labQueue("compound", draft).length})`], ["goals", "Goals & Rules"], ["history", "History & Luck"]], merchantLabTab, (tab) => { merchantLabTab = tab; renderActive(panel); })), main);
    if (["queue", "compound"].includes(merchantLabTab)) { labQueueRender(main, panel, draft, on); return; }
    merchantUpgradeTab = merchantLabTab === "history" ? "stats" : merchantGoalTab;
    const body = make("div", { class: "m3-upgrade-body" });
    Object.assign(body.style, {
      flex: "1",
      minHeight: "0",
      display: "flex",
      flexDirection: "column",
      overflow: merchantUpgradeTab === "rules" ? "hidden" : "auto",
      paddingBottom: "8px",
    });

    if (merchantLabTab === "goals") main.append(gxTabs([["rules", `Rules (${draft.upgrade.length + draft.compound.length})`], ["goal", "Manual"], ["statscrolls", "Stat scrolls"], ["policy", "Safety & Scrolls"]], merchantGoalTab, (tab) => { merchantGoalTab = tab; renderActive(panel); }, true));
    else main.append(labStats(panel));
    if (merchantUpgradeTab === "goal") {
      panel._upgradeGoalSeen = upgradeGoalSignature();
      upgradeGoalRender(body, panel, context.settings);
    } else if (merchantUpgradeTab === "statscrolls") {
      panel._statScrollSeen = statScrollSignature();
      statScrollRender(body, panel, context.settings);
    } else if (merchantUpgradeTab === "rules") {
      const presetBar = make("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", marginBottom: "10px" } });
      presetBar.append(make("span", { text: "Quick Add:", style: { color: "var(--gx-dim)", fontSize: "10px" } }));
      const addPreset = (label, itemsMap) => {
        let added = 0;
        Object.entries(itemsMap).forEach(([id, maxLv]) => {
          const meta = merchantItemMeta(id);
          if (!meta) return;
          if (!draft.policy[meta.kind === "compound" ? "allowRareCompoundScroll" : "allowRareScroll"] && meta.gradeAtZero >= 2) return;
          if (merchantUpgradeAddItem(draft, meta.kind, id, maxLv, context.settings)) added++;
        });
        statusNode(panel, added ? `Added ${added} item(s) from ${label}. Click Apply and Save to keep.` : `All eligible ${label} items are already listed.`);
        renderActive(panel);
      };
      presetBar.append(
        themedButton("+ Halloween Event", () => addPreset("Halloween Event", MERCHANT_EVENT_UPGRADE_PRESETS.halloween.items)),
        themedButton("+ Holiday / Winter", () => addPreset("Holiday / Winter", MERCHANT_EVENT_UPGRADE_PRESETS.holiday.items)),
        themedButton("+ All Fire Weapons", () => {
          let added = 0;
          (Array.isArray(trioGameData.items) ? trioGameData.items : []).forEach((item) => {
            const id = String(item?.id || "");
            const meta = merchantItemMeta(id);
            if (!meta || meta.kind !== "upgrade" || meta.type !== "weapon" || !/fire/i.test(id)) return;
            if (!draft.policy.allowRareScroll && meta.gradeAtZero >= 2) return;
            if (merchantUpgradeAddItem(draft, "upgrade", id, 7, context.settings)) added++;
          });
          statusNode(panel, added ? `Added ${added} fire weapon(s). Click Apply and Save to keep.` : "All eligible fire weapons are already listed.");
          renderActive(panel);
        }),
      );
      presetBar.style.flexShrink = "0";
      const smart = make("input", { type: "checkbox", checked: Boolean(draft.smart) });
      smart.addEventListener("change", () => { draft.smart = smart.checked; settingsDirty = true; });
      body.append(presetBar, make("label", { style: { display: "flex", alignItems: "center", gap: "8px", flexShrink: "0", marginBottom: "10px", cursor: "pointer" },
        title: "A piece is handed over once it reaches its target or the Merchant cannot take it further. The replaced piece comes back on the next pickup." },
        smart, make("span", { text: "Smart upgrades: bring finished pieces to the character wearing a lower level of the same item", style: { fontSize: "11px", color: "var(--gx-text)" } })));
      const allowRow = make("div", { class: "m3-upgrade-allow", style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px", flexShrink: "0", marginBottom: "10px", fontSize: "11px", color: "var(--gx-text)" } });
      const allow = (label, title, holder, key) => {
        const box = make("input", { type: "checkbox", checked: Boolean(holder[key]) });
        box.addEventListener("change", () => { holder[key] = box.checked; settingsDirty = true; renderActive(panel); });
        allowRow.append(make("label", { title, style: { display: "flex", alignItems: "center", gap: "6px", cursor: "pointer" } }, box, make("span", { text: label })));
      };
      allow("Rare Upgrade Scrolls", "Allow Rare Upgrade Scrolls where the item needs one, or where a High one is under Min % and a Rare one is not. Missing ones are bought for 1.6M each, with gold from the bank. Legendary and Ultimate scrolls are never used.", draft.policy, "allowRareScroll");
      allow("Rare Compound Scrolls", "Allow compounds that need a Rare Compound Scroll. Missing ones are bought for 9.2M each, with gold from the bank. Legendary scrolls are never used.", draft.policy, "allowRareCompoundScroll");
      MERCHANT_OFFERINGS.forEach(([id, label]) => allow(label, label + ": may be used on upgrades and compounds. Taken from the bag or bank" + (id === "offeringp" ? "; a few are bought from Ponty for rare gear on the list." : ", never bought."), draft.policy.offerings, id));
      allowRow.prepend(make("span", { text: "Allow:", style: { color: "var(--gx-dim)" } }));
      body.append(allowRow);
      const rulesScroll = make("div", { class: "m3-upgrade-rules", style: { flex: "0 1 auto", maxHeight: "48%", overflowY: "auto", paddingRight: "4px", marginBottom: "8px" } });
      rulesScroll.append(
        merchantUpgradeSection("upgrade", draft, ownedCounts, panel),
        merchantUpgradeSection("compound", draft, ownedCounts, panel),
      );
      body.append(rulesScroll);

      const addSection = make("div", { class: "m3-upgrade-section", style: { flex: "1", minHeight: "140px", display: "flex", flexDirection: "column", marginTop: "0", paddingTop: "8px" } }, make("div", { class: "m3-upgrade-title", text: "Add Item" }));
      const searchInput = make("input", { type: "text", value: merchantUpgradeAddSearch, placeholder: "Search all upgradeable / compoundable items...", style: { width: "100%", flexShrink: "0", padding: "6px 8px", marginBottom: "6px", background: "var(--gx-card)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" } });
      const resultsBox = make("div", { class: "m3-upgrade-results", style: { flex: "1", minHeight: "100px", overflowY: "auto", border: "1px solid var(--gx-edge)", borderRadius: "4px", background: "var(--gx-bg)", padding: "4px" } });
      const existingIds = new Set([...draft.upgrade, ...draft.compound].map((r) => String(r?.name || "")));
      const allEligible = (Array.isArray(trioGameData.items) ? trioGameData.items : [])
        .map((item) => merchantItemMeta(item?.id))
        .filter((meta) => meta && !existingIds.has(meta.id) && !merchantNeverSellName(context.settings, meta.id))
        .sort((a, b) => a.name.localeCompare(b.name));
      const renderSearchResults = () => {
        resultsBox.replaceChildren();
        const q = merchantUpgradeAddSearch.trim().toLowerCase();
        const matches = allEligible.filter((m) => !q || m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q)).slice(0, 120);
        if (!matches.length) {
          resultsBox.append(make("div", { text: q ? ([...existingIds].some((id) => id.includes(q) || merchantLootItemLabel(id).toLowerCase().includes(q)) ? "Already in the list above." : "No matching items found.") : "All eligible items are already listed.", style: { color: "var(--gx-dim)", padding: "6px", fontSize: "10px" } }));
          return;
        }
        matches.forEach((m) => {
          const itemRow = make("div", { style: { display: "flex", alignItems: "center", gap: "8px", padding: "3px 6px", borderBottom: "1px solid var(--gx-edge)" } });
          itemRow.append(merchantUpgradeSmallIcon(m.skin, 20));
          const info = make("div", { style: { flex: "1", minWidth: "0" } });
          info.append(make("div", { text: m.name + (m.gradeAtZero >= 2 ? "  ⚠ Rare@+0" : ""), style: { fontSize: "11px", color: m.gradeAtZero >= 2 ? "#fbbf24" : "var(--gx-text)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, title: m.id }));
          info.append(upgradeCountLine(m.id, ownedCounts));
          const kindTag = make("span", { text: m.kind === "compound" ? "C" : "U", style: { fontSize: "10px", padding: "1px 5px", borderRadius: "3px", border: "1px solid " + (m.kind === "compound" ? "#b991ff" : "var(--gx-lime)"), color: m.kind === "compound" ? "#d8b4fe" : "var(--gx-lime)" } });
          const addBtn = make("button", { type: "button", class: "m3-production-add", text: "+ Add" });
          Object.assign(addBtn.style, { margin: "0", padding: "2px 8px", fontSize: "10px" });
          addBtn.addEventListener("click", () => {
            if (merchantUpgradeAddItem(draft, m.kind, m.id, m.kind === "compound" ? 3 : 7, context.settings)) renderActive(panel);
          });
          itemRow.append(info, kindTag, addBtn);
          resultsBox.append(itemRow);
        });
      };
      searchInput.addEventListener("input", () => { merchantUpgradeAddSearch = searchInput.value; ownedCounts = merchantUpgradeOwnedCounts(); renderSearchResults(); resultsBox.scrollTop = 0; });
      renderSearchResults();
      addSection.append(searchInput, resultsBox);
      body.append(addSection);
    } else if (merchantUpgradeTab === "policy") {
      const p = draft.policy;
      const grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "10px" } });
      const fieldCard = (title, help, input) => {
        const card = make("label", { style: { display: "flex", flexDirection: "column", gap: "4px", padding: "8px 10px", border: "1px solid var(--gx-edge)", borderRadius: "6px", background: "var(--gx-card)" } });
        card.append(make("span", { text: title, style: { color: "var(--gx-lime)", fontSize: "11px", fontWeight: "700" } }), input, make("span", { text: help, style: { color: "var(--gx-dim)", fontSize: "9px", lineHeight: "1.35" } }));
        return card;
      };
      const mkNum = (val, min, max, onChange) => {
        const inp = make("input", { type: "number", min: String(min), max: String(max), value: String(val), style: { width: "100%", padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" } });
        inp.addEventListener("input", () => { onChange(inp.value); settingsDirty = true; });
        return inp;
      };
      const upgMinInp = make("input", { type: "text", value: merchantUpgradeScrollMapToText(p.upgradeMinScroll), placeholder: "e.g. 5:2", style: { width: "100%", padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" } });
      upgMinInp.addEventListener("input", () => { p.upgradeMinScroll = merchantUpgradeTextToScrollMap(upgMinInp.value); settingsDirty = true; });
      const cmpMinInp = make("input", { type: "text", value: merchantUpgradeScrollMapToText(p.compoundMinScroll), placeholder: "e.g. 2:1", style: { width: "100%", padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" } });
      cmpMinInp.addEventListener("input", () => { p.compoundMinScroll = merchantUpgradeTextToScrollMap(cmpMinInp.value); settingsDirty = true; });
      const slotSel = make("select", { style: { width: "100%", padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" } });
      [["calibration", "Use the lucky slot"], ["off", "Off: upgrade items where they lie"]].forEach(([v, l]) => slotSel.append(make("option", { value: v, text: l })));
      slotSel.value = p.slotMode === "off" ? "off" : "calibration";
      slotSel.addEventListener("change", () => { p.slotMode = slotSel.value; settingsDirty = true; });

      grid.append(
        fieldCard("Upgrade min scroll by level", "level:grade (0=Normal, 1=High, 2=Rare). Example: 5:2 uses Rare from +5.", upgMinInp),
        fieldCard("Compound min scroll by level", "level:grade (0=Normal, 1=High, 2=Rare). Example: 2:1 uses High from +2.", cmpMinInp),
        fieldCard("Titled items: lowest chance %", "Shiny, Lucky and other titled pieces are only upgraded or compounded at this chance or better, never mixed with plain ones. The better scrolls you allow are used to reach it.", mkNum(Math.round(number(p.titledMinChance ?? 0.99) * 1000) / 10, 0, 100, (v) => { p.titledMinChance = Math.max(0, Math.min(100, Number(v) || 0)) / 100; })),
        fieldCard("Restock scrolls below", "Buy more scrolls when inventory drops below this count.", mkNum(p.scrollMin, 0, 999, (v) => { p.scrollMin = Number(v) || 0; })),
        fieldCard("Scrolls bought per trip", "Max scrolls purchased in a single restock trip.", mkNum(p.scrollBuy, 1, 999, (v) => { p.scrollBuy = Number(v) || 10; })),
        fieldCard("Max scroll purchase budget", "Gold cap for a single scroll restock purchase.", mkNum(p.scrollBudget, 0, 1000000000, (v) => { p.scrollBudget = Number(v) || 0; })),
        fieldCard("Gold withdraw amount", "Gold to withdraw from bank when running low.", mkNum(p.goldWithdraw, 0, 1000000000, (v) => { p.goldWithdraw = Number(v) || 0; })),
        fieldCard("Keep free bag slots", "Reserve this many open inventory slots for scrolls & loot.", mkNum(p.keepFreeSlots, 0, 20, (v) => { p.keepFreeSlots = Number(v) || 0; })),
        fieldCard("Lucky slot", "One bag slot of every character makes upgrades succeed more often, by about 2 points. Compounds do not have one.", slotSel),
      );
      body.append(grid);
    } else {
      const st = merchantReadUpgraderStats();
      const runStore = merchantReadUpgraderRuns();
      const slotMode = draft.policy?.slotMode || "calibration";
      const allRunEntries = [];
      if (runStore.active) allRunEntries.push({ id: "__active__", label: "Active run", data: runStore.active, isActive: true });
      runStore.runs.forEach((r, idx) => allRunEntries.push({ id: r.id || ("run-" + idx), label: "Past run", data: r, isActive: false }));

      const fmtPct = (s, a) => (a > 0 ? ((100 * s) / a).toFixed(1) + "%" : "—");
      const fmtRunLabel = (r, isActive) => {
        const dt = r.start ? new Date(Number(r.start)).toLocaleString() : "Unknown time";
        const statusMark = isActive ? "●" : (r.end ? "✓" : "…");
        const att = Number(r.attempts || 0);
        const suc = Number(r.success || 0);
        const rate = att > 0 ? ((100 * suc) / att).toFixed(1) + "%" : "-";
        return `${dt} ${statusMark} · ${suc}/${att} (${rate}) · ${formatNumber(r.goldSpent || 0)} gold`;
      };
      const metricRow = (label, value, color = "var(--gx-text)") => make("div", {
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          padding: "3px 0",
          borderBottom: "1px solid var(--gx-edge)",
          fontSize: "11px",
        },
      }, make("span", { text: label, style: { color: "var(--gx-dim)" } }), make("span", { text: String(value), style: { color, fontWeight: "600" } }));

      const runsSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: `Saved Runs (${runStore.runs.length + (runStore.active ? 1 : 0)})` }));
      const validSelection = merchantUpgradeSelectedRunId === "__all__" || allRunEntries.some((x) => x.id === merchantUpgradeSelectedRunId);
      if (!validSelection) merchantUpgradeSelectedRunId = "__all__";
      if (!allRunEntries.length && !st) {
        runsSec.append(make("div", { class: "m3-production-empty", text: "No saved Event Upgrader runs found yet. Run Halloween-Combine or record upgrades in-game to populate history." }));
      } else {
        const runSelect = make("select", {
          style: {
            width: "100%",
            padding: "5px 8px",
            borderRadius: "4px",
            border: "1px solid var(--gx-edge)",
            background: "var(--gx-bg)",
            color: "var(--gx-text)",
            fontSize: "11px",
          },
        });
        runSelect.append(make("option", {
          value: "__all__",
          text: st ? `All-time cumulative (${Number(st.success || 0)}/${Number(st.attempts || 0)} · ${fmtPct(Number(st.success || 0), Number(st.attempts || 0))} · ${formatNumber(st.goldSpent || 0)} gold)` : "All-time cumulative (no totals saved yet)",
        }));
        allRunEntries.forEach((entryItem) => {
          runSelect.append(make("option", {
            value: entryItem.id,
            text: fmtRunLabel(entryItem.data, entryItem.isActive),
          }));
        });
        runSelect.value = merchantUpgradeSelectedRunId;
        runSelect.addEventListener("change", () => {
          merchantUpgradeSelectedRunId = runSelect.value;
          renderActive(panel);
        });
        runsSec.append(runSelect);
      }
      body.append(runsSec);

      const selectedRun = merchantUpgradeSelectedRunId !== "__all__"
        ? (allRunEntries.find((x) => x.id === merchantUpgradeSelectedRunId)?.data || null)
        : null;
      const view = selectedRun || st || { attempts: 0, success: 0, fail: 0, goldSpent: 0, byItem: {}, byLevel: { upgrade: {}, compound: {} }, history: [] };
      const isCumulative = !selectedRun;
      const vAttempts = Number(view.attempts || 0);
      const vSuccess = Number(view.success || 0);
      const vFail = Number(view.fail || 0);
      const vHistory = Array.isArray(view.history) ? view.history : [];
      const last20 = vHistory.slice(-20);
      const last20Ok = last20.filter((h) => h && h.ok).length;
      const last20Rate = last20.length ? `${last20Ok}/${last20.length} (${((100 * last20Ok) / last20.length).toFixed(1)}%)` : "—";
      const elapsedHrs = (() => {
        const start = Number(view.start || view.since || 0);
        const end = Number(view.end || Date.now());
        return start > 0 && end > start ? (end - start) / 3600000 : 0;
      })();
      const attemptsPerHr = elapsedHrs > 0.01 && vAttempts > 0 ? (vAttempts / elapsedHrs).toFixed(1) : "—";

      body.append(luckySlotSection(panel, slotMode));

      const sSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: isCumulative ? "Overview (All-Time)" : `Overview (${selectedRun.end ? "Saved Run" : "Active Run"})` }));
      const kpi = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "6px", marginBottom: "8px" } });
      [
        ["success", vSuccess, "#4ade80", "#142619", "#245432"],
        ["failed", vFail, "#f87171", "#2b1616", "#5c2626"],
        ["rate", fmtPct(vSuccess, vAttempts), "#cbd5e1", "var(--gx-card)", "var(--gx-edge)"],
      ].forEach(([lbl, val, col, bg, bd]) => {
        kpi.append(make("div", { style: { padding: "8px 6px", border: `1px solid ${bd}`, borderRadius: "6px", background: bg, textAlign: "center" } },
          make("div", { text: String(val), style: { fontSize: "18px", fontWeight: "700", color: col, lineHeight: "1.1" } }),
          make("div", { text: lbl, style: { fontSize: "10px", color: "#a6aec0", marginTop: "2px" } })));
      });
      sSec.append(
        kpi,
        metricRow("Last 20 rate", last20Rate, last20.length ? "var(--gx-lime)" : "var(--gx-dim)"),
        isCumulative ? metricRow("Current streak", st?.streak || 0, (st?.streak || 0) > 0 ? "#4ade80" : (st?.streak || 0) < 0 ? "#f87171" : "#cbd5e1") : null,
        isCumulative ? metricRow("Best win / worst fail streak", `${st?.bestStreak || 0} / ${st?.worstStreak || 0}`) : null,
        isCumulative ? metricRow("Items reached max", st?.maxed || 0, "#fbbf24") : null,
        isCumulative ? metricRow("Items destroyed", st?.itemsLost || 0, (st?.itemsLost || 0) > 0 ? "#f87171" : "#cbd5e1") : null,
        metricRow("Attempts / hr", attemptsPerHr),
      );
      body.append(sSec);

      const econSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: "Economy" }));
      const vGold = Number(view.goldSpent || 0);
      const vLost = Object.entries(isObject(view.byItem) ? view.byItem : {}).reduce((sum, [id, counts]) => {
        const lost = merchantItemMeta(id);
        return sum + (Number(counts?.f) || 0) * (lost?.g || 0) * (lost?.kind === "compound" ? 3 : 1);
      }, 0);
      const liveMch = characterStateFor(MERCHANT_NAME) || stateFor(MERCHANT_NAME) || {};
      const goldOnHand = Number(liveMch.gold ?? 0);
      const scrollsObj = isCumulative && isObject(st?.scrollsUsed) ? st.scrollsUsed : {};
      const scrollEntries = Object.entries(scrollsObj).filter(([, c]) => Number(c) > 0);
      econSec.append(
        metricRow("Scrolls and primlings used (shop price)", formatNumber(vGold), "#ffd98a"),
        metricRow("Destroyed items (shop price)", formatNumber(vLost), vLost > 0 ? "#f87171" : "#cbd5e1"),
        metricRow("Gold per success", vSuccess > 0 ? formatNumber(Math.round(vGold / vSuccess)) : "—"),
        isCumulative ? metricRow("Gold per maxed item", (st?.maxed || 0) > 0 ? formatNumber(Math.round(vGold / st.maxed)) : "—") : null,
        isCumulative ? metricRow("Bank trips", st?.bankTrips || 0) : null,
        metricRow("Gold on hand", goldOnHand > 0 ? formatNumber(goldOnHand) : "—", "#fde68a"),
        isCumulative ? metricRow("Materials used", scrollEntries.length ? scrollEntries.map(([id, c]) => `${merchantLootItemLabel(id)}: ${formatNumber(c)}`).join(" · ") : "—", "var(--gx-lime)") : null,
      );
      body.append(econSec);

      const byItem = isObject(view.byItem) ? Object.entries(view.byItem).filter(([, d]) => d && Number(d.a) > 0) : [];
      if (byItem.length) {
        const biSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: "By Item" }));
        byItem.sort((a, b) => Number(b[1].a || 0) - Number(a[1].a || 0)).slice(0, 15).forEach(([itemId, d]) => {
          biSec.append(metricRow(
            merchantLootItemLabel(itemId),
            `${d.s || 0}/${d.a || 0} (${fmtPct(d.s || 0, d.a || 0)})`,
            "#cbd5e1",
          ));
        });
        body.append(biSec);
      }
      const byLvUpg = isObject(view.byLevel?.upgrade) ? Object.entries(view.byLevel.upgrade).filter(([, d]) => d && Number(d.a) > 0) : [];
      const byLvCmp = isObject(view.byLevel?.compound) ? Object.entries(view.byLevel.compound).filter(([, d]) => d && Number(d.a) > 0) : [];
      if (byLvUpg.length || byLvCmp.length) {
        const blSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: "By Level" }));
        byLvUpg.sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([lv, d]) => {
          blSec.append(metricRow(`Upgrade +${lv} → +${Number(lv) + 1}`, `${d.s || 0}/${d.a || 0} (${fmtPct(d.s || 0, d.a || 0)})`, "var(--gx-lime)"));
        });
        byLvCmp.sort((a, b) => Number(a[0]) - Number(b[0])).forEach(([lv, d]) => {
          blSec.append(metricRow(`Compound +${lv} → +${Number(lv) + 1}`, `${d.s || 0}/${d.a || 0} (${fmtPct(d.s || 0, d.a || 0)})`, "#d4b9ff"));
        });
        body.append(blSec);
      }

      if (vHistory.length) {
        const hSec = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: `Recent Attempts (last ${Math.min(20, vHistory.length)})` }));
        vHistory.slice(-20).reverse().forEach((h) => {
          const ts = h.t ? new Date(Number(h.t)).toLocaleTimeString([], { hour12: false }) : "--:--:--";
          const row = make("div", {
            style: {
              display: "grid",
              gridTemplateColumns: "62px 1fr auto",
              gap: "8px",
              padding: "2px 0",
              borderBottom: "1px solid var(--gx-edge)",
              fontSize: "10px",
              alignItems: "center",
            },
          },
          make("span", { text: ts, style: { color: "var(--gx-dim)" } }),
          make("span", { text: `${merchantLootItemLabel(h.n)} +${h.l} → +${Number(h.l) + 1} (${h.k || "upgrade"})`, style: { color: "var(--gx-text)" } }),
          make("span", { text: h.ok ? "SUCCESS" : "FAIL", style: { color: h.ok ? "#4ade80" : "#f87171", fontWeight: "700" } }));
          hSec.append(row);
        });
        body.append(hSec);
      }
    }

    const actions = make("div", { class: "gx-foot" }, make("span", { class: "gx-grow" }), gxButton("Close", () => { panel.remove(); stopRefresh(panel); }));
    if (["rules", "policy"].includes(merchantUpgradeTab)) actions.append(gxButton("Apply & Save", async () => {
      try {
        const fresh = merchantLootContext();
        await merchantUpgradePersist(fresh, draft);
        const ack = await sendMerchantSettingsApply(panel, "upgrade");
        merchantUpgradeDraft = null;
        settingsDirty = false;
        renderActive(panel);
        if (ack?.ok) statusNode(panel, "Merchant upgrade & compound rules saved and applied to the Merchant runtime.");
      } catch (error) { statusNode(panel, error.message || "Unable to save Merchant upgrade rules.", true); }
    }, "go"));
    main.append(body);
    content.append(actions);
    if (merchantUpgradeTab === "rules" && panel.upgradeScroll) {
      body.querySelector(".m3-upgrade-rules").scrollTop = panel.upgradeScroll[0];
      body.querySelector(".m3-upgrade-results").scrollTop = panel.upgradeScroll[1];
    }
  }
  const MERCHANT_EVENT_CATALOG = {
    holidayseason: {
      name: "Holiday Season", icon: "🎄", color: "#7ACA8B", endUtc: "2027-01-04T06:00:00.000Z",
      summary: "Turn in Ornaments (Jayson), Candy Canes (Santa), and Mistletoe (Faith). Includes Reindeer Rescue in Winterland, nightly Ice Golem at 00:00, and +25% bonus Shells on purchases.",
      drops: [["Ornaments", "0.06% (1/1,667)", "ornament"], ["Mistletoe", "0.18% (1/556)", "mistletoe"], ["Candy Cane", "0.05% (1/2,000)", "candycane"], ["Holiday Gift Box", "0.01% (1/10,000)", "gift0"], ["Orb of Scattered Cloud", "1/100M"]],
      npcs: ["Jayson (ornaments) — winterland (-137, -193)", "Santa (candycane) — winterland (1242, -1631)", "Faith (mistletoe) — winter_inn (94, -181)", "Frozen Reindeer (Reindeer Rescue) — winterland (1175, -1562)"],
      items: [["ornament", "Ornaments"], ["candycane", "Candy Cane"], ["mistletoe", "Mistletoe"], ["gift0", "Holiday Gift Box"]],
    },
    anniversary: {
      name: "10th Anniversary", icon: "🎂", color: "#F0B742",
      summary: "Collect cake slices and Anniversary Gifts globally, visit the featured player with a visit ticket, craft all 10 anniversary recipes at the Baker, and compound event copies.",
      drops: [["Anniversary Gift", "1/1,500", "anniversarygift"], ["6 Cake Slices", "1/50,000 each"]],
      recipes: [
        ["sixcake", "Six-Flavor Cake — 6 slices + 100k"],
        ["candleward", "Candle Ward — sixcake + shield + 3 bronze + 40 leather + 2M"],
        ["guestbook", "Guestbook — sixcake + wbook0 + ink + 2 voidthread + 30 drapes + 2M"],
        ["paradequiver", "Parade Quiver — sixcake + quiver + 6 stormfeather + 40 leather + 2M"],
        ["homecominghelm", "Homecoming Helm — sixcake + helmet1 + 2 bronze + 20 drapes + 2M"],
        ["homecomingcoat", "Homecoming Coat — sixcake + coat1 + 3 bronze + 60 drapes + 2M"],
        ["homecomingcape", "Homecoming Cape — sixcake + cape + 4 voidthread + 80 drapes + 2M"],
        ["reunionbow", "Reunion Bow — 2 sixcake + t2bow + 20 stormfeather + 4 ether + 4M"],
        ["keepsakependant", "Keepsake Pendant — sixcake + hpamulet + bronze + 20 drapes + 1M"],
        ["makeawishjar", "Make-a-Wish Jar — sixcake + 250k"],
      ],
      items: [["sixcake", "Cakes"], ["anniversarygift", "Gifts"], ["guestbook", "Guestbook"], ["keepsakependant", "Keepsake Pendant"]],
    },
    halloween: {
      name: "Halloween", icon: "🎃", color: "#F5A05B", endUtc: "2026-11-03T00:00:00.000Z",
      summary: "Global candy drops with faster Jr./Green Jr. respawns (480s), Witch's Cipher (06:00 & 18:00), Headless Horseman (00:00), Graveyard Rising (every 2h at :30), and Trick or Treat.",
      drops: [["Candy (candy0)", "1/20,000", "candy0"], ["Candy (candy1)", "0.125% (1/800)", "candy1"]],
      details: [
        "Witch's Cipher (28m total / 20m gather): verdantspore, frostscale, embercoal, gloomfeather — 1/right slot, 50 first crack of UTC day",
        "Headless Horseman (40m nightly at 00:00): Spooky Forest graveyard",
        "Graveyard Rising (every 2h at :30, 10m): 3 waves (12 zombies → 16+3 ghouls → 20+6 ghouls) + Gargoyle",
        "Trick or Treat: 7 doors in halloween/spookytown, 14 knocks, 70% treat (85% in costume), stamps at 10 (Witch's Parcel) & 40 (Sinister Laugh)",
      ],
      items: [["candy0", "Candy 0"], ["candy1", "Candy 1"], ["witchparcel", "Witch Parcel"], ["verdantspore", "Verdant Spore"], ["frostscale", "Frost Scale"], ["embercoal", "Ember Coal"], ["gloomfeather", "Gloom Feather"]],
    },
    lunarnewyear: {
      name: "Lunar New Year", icon: "🧧", color: "#EF7272",
      summary: "Seasonal main map theme with global Red/Brown Envelope drops and rare Old Paper Money.",
      drops: [["Brown Envelope", "1/20,000", "brownenvelope"], ["Old Paper Money", "1/10B", "5bucks"]],
      items: [["brownenvelope", "Brown Envelope"], ["5bucks", "Old Paper Money"]],
    },
    valentines: {
      name: "Valentines", icon: "💝", color: "#F08AB6",
      summary: "Candy Pops drop globally from monsters alongside Love Goo and Cupid encounters.",
      drops: [["Candy Pop", "0.1% (1/1,000)", "candypop"]],
      items: [["candypop", "Candy Pop"]],
    },
    egghunt: {
      name: "Egg Hunt", icon: "🥚", color: "#AFD778",
      summary: "Easter Eggs and rare Golden Eggs drop globally. Enabled year-round on Hardcore realms.",
      drops: [["Easter Eggs", "0.9% (1/111)", "eastereggs"], ["Golden Egg", "1/200,000", "goldenegg"]],
      items: [["eastereggs", "Easter Eggs"], ["goldenegg", "Golden Egg"]],
    },
  };
  const MERCHANT_DELIVER_KEY = MERCHANT_NAME + ".MerchantDeliver.queueRequest";
  const MERCHANT_DELIVER_SLOTS = [
    ["earring1", "Earring 1"], ["helmet", "Helmet"], ["earring2", "Earring 2"], ["amulet", "Amulet"],
    ["mainhand", "Mainhand"], ["chest", "Chest"], ["offhand", "Offhand"], ["cape", "Cape"],
    ["ring1", "Ring 1"], ["pants", "Pants"], ["ring2", "Ring 2"], ["orb", "Orb"],
    ["belt", "Belt"], ["shoes", "Shoes"], ["gloves", "Gloves"], ["elixir", "Elixir"],
  ];
  let merchantDeliverState = {
    tab: "wizard",
    step: 1,
    source: "inventory",
    search: "",
    selectedKeys: new Set(),
    selectedItems: [],
    targetChar: LEADER_NAME,
    assignments: {},
    queue: [],
    sending: false,
  };
  function merchantDeliverReadSavedQueue() {
    const val = entry(MERCHANT_DELIVER_KEY)?.value;
    if (!isObject(val) || !Array.isArray(val.queue) || !val.queue.length) return null;
    return val;
  }
  function merchantDeliverReadLastResult() {
    const val = entry(MERCHANT_NAME + ".MerchantDeliver.lastResult")?.value;
    return isObject(val) ? val : null;
  }
  function merchantDeliverLoadSourceItems(source) {
    const out = [];
    if (source === "inventory") {
      const slots = characterStateFor(MERCHANT_NAME)?.inventory?.slots || [];
      slots.forEach((item, idx) => {
        if (!item || !item.name) return;
        out.push({
          key: `inv:${idx}:${item.name}:${item.level || 0}`,
          source: "inventory",
          tab: "bag",
          slot: idx,
          name: item.name,
          level: Number(item.level || 0),
          q: Math.max(1, Number(item.q || 1)),
          locked: Boolean(item.l),
        });
      });
    } else {
      const bank = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value;
      const saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot")?.value || {};
      if (Array.isArray(bank?.tabs)) {
        bank.tabs.forEach((tab, tabIdx) => {
          const tabName = tab?.name || `items${tabIdx}`;
          bankTabSlots(tab).forEach((item, slotIdx) => {
            if (!item || !item.name) return;
            out.push({
              key: `bank:${tabName}:${slotIdx}:${item.name}:${item.level || 0}`,
              source: "bank",
              tab: tabName,
              slot: slotIdx,
              name: item.name,
              level: Number(item.level || 0),
              q: Math.max(1, Number(item.q || 1)),
              locked: Boolean(item.l),
            });
          });
        });
      } else {
        Object.keys(saved).filter((k) => /^items\d+$/.test(k) && Array.isArray(saved[k])).forEach((tabName) => {
          saved[tabName].forEach((item, slotIdx) => {
            if (!item || !item.name) return;
            out.push({
              key: `bank:${tabName}:${slotIdx}:${item.name}:${item.level || 0}`,
              source: "bank",
              tab: tabName,
              slot: slotIdx,
              name: item.name,
              level: Number(item.level || 0),
              q: Math.max(1, Number(item.q || 1)),
              locked: Boolean(item.l),
            });
          });
        });
      }
    }
    if (source === "bank") {
      return out.sort((a, b) => merchantLootItemLabel(a.name).localeCompare(merchantLootItemLabel(b.name)) || b.level - a.level);
    }
    return out;
  }
  function merchantDeliverResetDraft() {
    merchantDeliverState.step = 1;
    merchantDeliverState.search = "";
    merchantDeliverState.selectedKeys = new Set();
    merchantDeliverState.selectedItems = [];
    merchantDeliverState.assignments = {};
  }
  function merchantDeliverCommitBatch() {
    const slotByKey = {};
    Object.entries(merchantDeliverState.assignments).forEach(([slot, key]) => {
      if (key) slotByKey[key] = slot;
    });
    const batch = {
      id: "del-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
      targetChar: merchantDeliverState.targetChar,
      source: merchantDeliverState.source,
      items: merchantDeliverState.selectedItems.map((it) => ({
        name: it.name,
        level: it.level,
        q: it.q,
        source: it.source,
        tab: it.tab,
        slot: it.slot,
        targetSlot: slotByKey[it.key] || null,
      })),
    };
    merchantDeliverState.queue.push(batch);
    return batch;
  }
  /** Forgets the saved delivery and its result. The items stay where they are. */
  async function merchantDeliverClearSaved(panel, saved) {
    try {
      const last = merchantDeliverReadLastResult();
      const entries = { [MERCHANT_DELIVER_KEY]: { ...saved, queue: [] } };
      if (last && last.id === saved.id) entries[MERCHANT_NAME + ".MerchantDeliver.lastResult"] = { id: saved.id, completedAt: Date.now(), ok: true, cleared: true, summary: [] };
      await writeEntries(entries);
      renderActive(panel);
      statusNode(panel, "Saved delivery cleared.");
    } catch (error) {
      statusNode(panel, error.message || "Could not clear the saved delivery.", true);
    }
  }
  async function merchantDeliverSendQueue(panel, queueToSend, clearLocalQueue = true) {
    if (merchantDeliverState.sending || !Array.isArray(queueToSend) || !queueToSend.length) return;
    merchantDeliverState.sending = true;
    try {
      const payload = {
        id: "deliver:" + Date.now() + ":" + Math.floor(Math.random() * 1000000),
        requestedAt: Date.now(),
        source: "CaracAL+",
        queue: clone(queueToSend),
      };
      await writeEntries({ [MERCHANT_DELIVER_KEY]: payload });
      statusNode(panel, "Sending delivery queue to Merchant...");
      const resp = await fetch(MERCHANT_ACTION_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "deliver", payload }),
        cache: "no-store",
      }).catch(() => null);
      const body = resp ? await resp.json().catch(() => ({})) : {};
      if (clearLocalQueue) {
        merchantDeliverState.queue = [];
        merchantDeliverResetDraft();
      }
      merchantDeliverState.tab = "queue";
      renderActive(panel);
      if (resp && resp.ok && body.ok !== false && body.queued) {
        statusNode(panel, "The Merchant is busy. He brings it as soon as his current job is done.");
      } else if (resp && resp.ok && body.ok !== false) {
        statusNode(panel, `Delivery started (${queueToSend.length} character batch(es))!`);
      } else {
        statusNode(panel, body.error || "The Merchant is not running. The delivery is saved and he brings it when he is back.", true);
      }
    } catch (error) {
      statusNode(panel, error.message || "Could not send delivery queue.", true);
    } finally {
      merchantDeliverState.sending = false;
    }
  }
  const LEO_CRAFT_REQUEST_KEY = MERCHANT_NAME + ".LeoCraft.request";
  const LEO_CRAFT_STATUS_KEY = MERCHANT_NAME + ".LeoCraft.status";
  const leoCraftState = { search: "", ready: false, picked: new Map(), maxGold: "", returnLeftovers: true, requestId: null, scroll: 0, marketAt: 0 };
  function leoCraftRecipes() {
    return Object.entries(isObject(trioGameData.craft) ? trioGameData.craft : {})
      .filter(([, recipe]) => isObject(recipe) && !recipe.quest && Array.isArray(recipe.items))
      .map(([id, recipe]) => ({ id, label: merchantLootItemLabel(id), cost: Number(recipe.cost) || 0,
        parts: recipe.items.map((part) => ({ q: Number(part[0]) || 1, name: String(part[1]), level: Number(part[2]) || 0 })) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  function leoCraftStock(withStored = true) {
    const stock = new Map();
    [...merchantDeliverLoadSourceItems("inventory"), ...merchantDeliverLoadSourceItems("bank")].forEach((item) => {
      if (!item.locked) stock.set(item.name + "+" + item.level, (stock.get(item.name + "+" + item.level) || 0) + item.q);
    });
    if (withStored) storedItems().forEach((item) => {
      const key = item.name + "+" + (Number(item.level) || 0);
      if (!item.l) stock.set(key, (stock.get(key) || 0) + (Number(item.q) || 1));
    });
    return stock;
  }
  async function leoCraftSend(panel, request) {
    leoCraftState.requestId = "leo:" + Date.now() + ":" + Math.floor(Math.random() * 1000000);
    try {
      await writeEntries({ [LEO_CRAFT_REQUEST_KEY]: { id: leoCraftState.requestId, source: "CaracAL+", requestedAt: Date.now(), ...request } });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      statusNode(panel, request.op === "stop" ? "Told the Merchant to stop." : "Sent to the Merchant. He starts when his current job is done.");
    } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
  }
  function leoCraftSignature() { return JSON.stringify([entry(LEO_CRAFT_STATUS_KEY)?.value, entry(LEO_CRAFT_REQUEST_KEY)?.value, [...leoCraftStock()]]); }
  /** Boxes and other things to open that can hold this item. */
  function leoCraftBoxes(name) {
    return Object.entries(trioGameData.drops?.tables || {}).filter(([box, table]) => gameCatalogItem(box) && Array.isArray(table) && table.some((row) => Array.isArray(row) && row[1] === name))
      .map(([box]) => merchantLootItemLabel(box));
  }
  /** The other ways to a material that the Merchant cannot buy in town: Leo makes it, a player sells it, a monster or a box holds it. */
  function leoCraftWays(panel, part, short, recipes, pick) {
    const ways = make("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px", margin: "3px 0" } }), label = merchantLootItemLabel(part.name) + (part.level ? " +" + part.level : "");
    const button = (text, title, run) => {
      const node = themedButton(text, run);
      Object.assign(node.style, { padding: "2px 7px", fontSize: "10px", minHeight: "0" });
      node.title = title;
      node.dataset.visitorMay = "";
      node.addEventListener("click", (event) => event.stopPropagation());
      return node;
    };
    ways.append(make("span", { text: "Get " + formatNumber(short) + " × " + label + ":", style: { color: "var(--gx-dim)" } }));
    if (!part.level && recipes.some((recipe) => recipe.id === part.name)) ways.append(button("🔨 Let Leo make it", "Adds " + label + " to this list", () => pick(part.name, short)));
    const asks = marketGroups(isObject(merchantMarketState) ? merchantMarketState : {}).get(marketKey(part))?.asks || [];
    if (!asks.length) ways.append(make("span", { text: "No player sells it now", style: { color: "var(--gx-dim)" } }));
    else ways.append(button("🛒 Players sell it from " + marketGold(asks[0].price), "Opens the Player Market. The Merchant buys what you put in the cart there.", () => {
      Object.assign(merchantMarketFilter, { query: label, server: "" });
      marketTab = "asks";
      marketSort = "low";
      const market = openDashboard("merchant-market");
      if (market) renderActive(market);
    }));
    const drops = (trioGameData.bestiary || []).some((monster) => (monster.drops || []).some((row) => row[1] === part.name));
    if (drops) ways.append(button("🎯 Who drops it", "Opens the drop calculator", () => {
      Object.assign(dropState, { item: part.name, search: merchantLootItemLabel(part.name) });
      const window = openDashboard("drop-calculator");
      if (window) renderActive(window);
    }));
    const boxes = leoCraftBoxes(part.name);
    if (part.level) ways.append(make("span", { text: "Or upgrade one to +" + part.level, style: { color: "var(--gx-dim)" } }));
    if (boxes.length) ways.append(make("span", { text: "Also found in " + boxes.join(", "), style: { color: "var(--gx-dim)" } }));
    return ways;
  }
  function renderMerchantCraft(content, panel) {
    if (panel) panel._leoCraftSeen = leoCraftSignature();
    if (panel) Object.assign(panel.style, { resize: "both", overflow: "hidden", minHeight: "380px", display: "flex", flexDirection: "column" });
    Object.assign(content.style, { display: "flex", flexDirection: "column", flex: "1 1 auto", height: "auto", minHeight: "0", overflow: "hidden", boxSizing: "border-box", padding: "0" });
    const state = leoCraftState, picked = state.picked, stock = leoCraftStock(), recipes = leoCraftRecipes();
    const vendorPrice = (part) => (!part.level && Number(trioGameData.vendorPrices?.[part.name])) || 0;
    const held = (part) => stock.get(part.name + "+" + part.level) || 0;
    const possible = (recipe) => Math.min(...recipe.parts.map((part) => (vendorPrice(part) ? 9999 : Math.floor(held(part) / part.q))));
    const costOf = (recipe, count) => recipe.parts.reduce((sum, part) => sum + vendorPrice(part) * Math.max(0, part.q * count - held(part)), recipe.cost * count);
    const field = { padding: "5px 7px", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "11px var(--gx-font)" };

    const status = entry(LEO_CRAFT_STATUS_KEY)?.value, request = entry(LEO_CRAFT_REQUEST_KEY)?.value;
    const waiting = isObject(request) && request.op === "start" && request.id !== status?.id && Date.now() - Number(request.requestedAt) < 600000;
    const running = isObject(status) && !status.finishedAt;
    if (waiting || isObject(status)) {
      const box = make("div", { style: { flexShrink: "0", margin: "10px 12px 0", padding: "8px 10px", borderRadius: "6px", border: "1px solid " + (waiting || running ? "var(--gx-lime)" : "var(--gx-edge)"), background: "var(--gx-card)", fontSize: "11px", maxHeight: "30%", overflowY: "auto" } });
      box.append(make("div", { text: waiting ? "Waiting for the Merchant to pick this up..." : running ? status.step || "Working..." : (status.message || "Finished.") + " (" + new Date(Number(status.finishedAt)).toLocaleTimeString() + ")", style: { color: "var(--gx-lime)", fontWeight: "700" } }));
      if (!waiting) (status.items || []).forEach((item) => box.append(make("div", { style: { display: "flex", justifyContent: "space-between", gap: "10px", padding: "2px 0" } },
        make("span", { text: merchantLootItemLabel(item.name) }),
        make("span", { text: [item.note, item.count ? item.done + "/" + item.count : item.done + " made"].filter(Boolean).join(" · "), style: { color: item.note ? "#fbbf24" : "#8eff8e", textAlign: "right" } }))));
      content.append(box);
    }

    const search = make("input", { type: "text", value: state.search, placeholder: "Search items or materials...", style: { ...field, flex: "1", minWidth: "0" } });
    const ready = make("input", { type: "checkbox", checked: state.ready });
    content.append(make("div", { style: { display: "flex", alignItems: "center", gap: "10px", padding: "10px 12px 8px", flexShrink: "0" } }, search,
      make("label", { style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "var(--gx-text)", cursor: "pointer", whiteSpace: "nowrap" } }, ready, make("span", { text: "Only what I have materials for" }))));

    const list = make("div", { style: { flex: "1 1 auto", minHeight: "80px", overflowY: "auto", margin: "0 12px", border: "1px solid var(--gx-edge)", borderRadius: "4px", background: "var(--gx-bg)" } });
    const total = make("span", { style: { fontSize: "11px", color: "var(--gx-dim)" } });
    const go = themedButton("", () => {
      const items = [...picked].map(([name, count]) => ({ name, count: count === "max" ? 0 : Math.max(1, Math.floor(Number(count)) || 1) }));
      if (!items.length) return;
      picked.clear();
      void leoCraftSend(panel, { op: "start", items, maxGold: Math.max(0, Number(state.maxGold) || 0), returnLeftovers: state.returnLeftovers });
    }, "primary");
    const update = () => {
      let gold = 0;
      picked.forEach((count, id) => { const recipe = recipes.find((r) => r.id === id); if (recipe) gold += costOf(recipe, count === "max" ? possible(recipe) : Number(count) || 0); });
      go.textContent = "🔨 CRAFT" + (picked.size ? " (" + picked.size + ")" : "");
      go.disabled = !picked.size;
      total.textContent = picked.size ? "Costs up to " + formatNumber(state.maxGold ? Math.min(gold, Number(state.maxGold)) : gold) + " gold" : "Pick one or more items";
    };
    const row = (recipe) => {
      const can = possible(recipe), selected = picked.has(recipe.id);
      const node = make("div", { style: { display: "grid", gridTemplateColumns: "18px 26px minmax(0,1fr) auto", alignItems: "center", gap: "8px", padding: "6px 8px", borderBottom: "1px solid var(--gx-edge)", cursor: "pointer", background: selected ? "rgba(23, 61, 70, 0.55)" : "" } });
      const materials = make("div", { style: { fontSize: "10px", lineHeight: "1.5" } });
      recipe.parts.forEach((part, index) => {
        const have = held(part), buys = have < part.q && vendorPrice(part);
        materials.append(make("span", { text: (index ? " · " : "") + merchantLootItemLabel(part.name) + (part.level ? " +" + part.level : "") + " " + formatNumber(have) + "/" + formatNumber(part.q) + (buys ? " (buys it for " + formatNumber(buys * (part.q - have)) + ")" : ""), style: { color: have >= part.q ? "#8eff8e" : buys ? "#ffd98a" : "#ff8b8b" } }));
      });
      const wanted = selected && picked.get(recipe.id) !== "max" ? Number(picked.get(recipe.id)) || 1 : 1;
      recipe.parts.filter((part) => held(part) < part.q * wanted && !vendorPrice(part)).forEach((part) => materials.append(leoCraftWays(panel, part, part.q * wanted - held(part), recipes, (name, count) => {
        const others = [...picked].filter(([id]) => id !== name && id !== recipe.id);
        picked.set(name, Math.max(count, Number(picked.get(name)) || 0));
        const first = picked.get(name);
        picked.clear();
        [[name, first], ...others, [recipe.id, wanted]].forEach(([id, amount]) => picked.set(id, amount));
        fill();
        update();
      })));
      const controls = make("div", { style: { display: "flex", alignItems: "center", gap: "6px" } });
      if (selected) {
        const count = picked.get(recipe.id);
        const amount = make("input", { type: "number", min: "1", max: "9999", value: count === "max" ? "" : String(count), placeholder: "all", title: "How many to make", style: { ...field, width: "64px" } });
        amount.addEventListener("input", () => { picked.set(recipe.id, amount.value ? Math.max(1, Math.min(9999, Math.floor(Number(amount.value)) || 1)) : "max"); update(); });
        const all = themedButton("ALL", () => { picked.set(recipe.id, "max"); amount.value = ""; update(); });
        all.title = "As many as the materials allow";
        controls.append(amount, all);
        controls.addEventListener("click", (event) => event.stopPropagation());
      } else controls.append(make("span", { text: can ? "can make " + formatNumber(can) : "missing materials", style: { fontSize: "10px", color: can ? "var(--gx-lime)" : "var(--gx-dim)" } }));
      node.append(make("span", { text: selected ? "☑" : "☐", style: { fontSize: "15px", color: selected ? "var(--gx-lime)" : "var(--gx-dim)" } }), merchantUpgradeSmallIcon(merchantItemMeta(recipe.id)?.skin || recipe.id, 24),
        make("div", { style: { minWidth: "0" } }, make("div", { style: { fontSize: "12px", fontWeight: "600", color: "var(--gx-text)" } }, make("span", { text: recipe.label }),
          make("span", { text: recipe.cost ? "  " + formatNumber(recipe.cost) + " gold each" : "", style: { fontSize: "10px", fontWeight: "400", color: "#ffd98a" } })), materials), controls);
      node.addEventListener("click", () => { if (picked.has(recipe.id)) picked.delete(recipe.id); else picked.set(recipe.id, 1); node.replaceWith(row(recipe)); update(); });
      return node;
    };
    const fill = () => {
      const query = state.search.trim().toLowerCase();
      const rank = (recipe) => (picked.has(recipe.id) ? 0 : possible(recipe) > 0 ? 1 : 2);
      const shown = recipes.filter((recipe) => picked.has(recipe.id) || ((!state.ready || possible(recipe) > 0) &&
        (!query || [recipe.id, recipe.label, ...recipe.parts.flatMap((part) => [part.name, merchantLootItemLabel(part.name)])].some((text) => text.toLowerCase().includes(query))))).sort((a, b) => rank(a) - rank(b));
      list.replaceChildren(...shown.map(row));
      if (!shown.length) list.append(make("div", { text: !recipes.length ? "Leo's recipes are not available yet. Restart the bots once, then reload this page." : "No recipes match.", style: { color: "var(--gx-dim)", padding: "10px", fontSize: "11px" } }));
      list.scrollTop = state.scroll;
    };
    search.addEventListener("input", () => { state.search = search.value; state.scroll = 0; fill(); });
    ready.addEventListener("change", () => { state.ready = ready.checked; state.scroll = 0; fill(); });
    list.addEventListener("scroll", () => { state.scroll = list.scrollTop; });
    content.append(list);
    if (Date.now() - state.marketAt > 60000) {
      state.marketAt = Date.now();
      void readMerchantMarketState(false, "merchant-market").then(() => { if (list.isConnected) fill(); }).catch(() => {});
    }

    const limit = make("input", { type: "number", min: "0", step: "100000", value: state.maxGold, placeholder: "no limit", title: "Stop when this much gold has been spent", style: { ...field, width: "110px" } });
    limit.addEventListener("input", () => { state.maxGold = limit.value; update(); });
    const leftovers = make("input", { type: "checkbox", checked: state.returnLeftovers });
    leftovers.addEventListener("change", () => { state.returnLeftovers = leftovers.checked; });
    const label = { display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", color: "var(--gx-text)" };
    content.append(make("div", { style: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 14px", padding: "10px 24px 14px 12px", flexShrink: "0" } },
      make("label", { style: label }, make("span", { text: "Max gold" }), limit),
      make("label", { style: { ...label, cursor: "pointer" } }, leftovers, make("span", { text: "Put leftover materials back" })),
      make("div", { style: { display: "flex", alignItems: "center", gap: "10px", marginLeft: "auto" } }, total,
        waiting || running ? themedButton("STOP", () => void leoCraftSend(panel, { op: "stop", items: [] })) : null, go)));
    fill();
    update();
  }
  function renderMerchantDeliver(content, panel) {
    if (panel) {
      Object.assign(panel.style, {
        resize: "both",
        overflow: "hidden",
        minHeight: "380px",
        display: "flex",
        flexDirection: "column",
      });
    }
    Object.assign(content.style, {
      display: "flex",
      flexDirection: "column",
      flex: "1 1 auto",
      height: "auto",
      minHeight: "0",
      overflow: "hidden",
      boxSizing: "border-box",
      padding: "0",
    });
    const savedQueueRecord = merchantDeliverReadSavedQueue();
    const pendingCount = merchantDeliverState.queue.length + (savedQueueRecord && !merchantDeliverState.queue.length ? savedQueueRecord.queue.length : 0);

    const tabBar = make("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: "6px",
        flexShrink: "0",
        padding: "8px 12px 6px",
        borderBottom: "1px solid var(--gx-edge)",
        background: "var(--gx-card)",
      },
    });
    const makeTabBtn = (id, label) => {
      const active = merchantDeliverState.tab === id;
      const b = make("button", {
        type: "button",
        text: label,
        style: {
          padding: "4px 12px",
          borderRadius: "5px",
          fontSize: "11px",
          fontWeight: active ? "700" : "500",
          cursor: "pointer",
          background: active ? "var(--gx-tint)" : "var(--gx-card)",
          color: active ? "var(--gx-lime)" : "var(--gx-dim)",
          border: "1px solid " + (active ? "var(--gx-lime)" : "var(--gx-edge)"),
        },
      });
      b.addEventListener("click", () => {
        merchantDeliverState.tab = id;
        renderActive(panel);
      });
      return b;
    };
    tabBar.append(
      makeTabBtn("wizard", "Deliver"),
      makeTabBtn("queue", `Queue (${pendingCount})`),
    );
    content.append(tabBar);

    const body = make("div", {
      class: "pi-body",
      style: {
        flex: "1",
        minHeight: "0",
        overflowY: "auto",
        padding: "12px",
      },
    });
    content.append(body);

    const renderFooter = (leftEls, rightEls) => {
      const footerBar = make("div", {
        class: "pi-actions",
        style: {
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "8px",
          flexShrink: "0",
          padding: "8px 22px 16px 12px",
          borderTop: "1px solid var(--gx-edge)",
          background: "var(--gx-bg)",
          boxSizing: "border-box",
          marginTop: "0",
        },
      });
      const left = make("div", { style: { display: "flex", gap: "6px" } }, ...leftEls);
      const right = make("div", { style: { display: "flex", gap: "6px", alignItems: "center" } }, ...rightEls);
      footerBar.append(left, right);
      content.append(footerBar);
    };

    const renderBatchCard = (batch, onRemove) => {
      const card = make("div", {
        style: {
          padding: "8px 10px",
          marginBottom: "8px",
          borderRadius: "6px",
          border: "1px solid var(--gx-edge)",
          background: "var(--gx-card)",
        },
      });
      const head = make("div", {
        style: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "5px" },
      },
      make("span", { text: `${batch.targetChar} · from ${batch.source}`, style: { fontSize: "12px", fontWeight: "700", color: "var(--gx-lime)" } }));
      if (onRemove) {
        const rm = make("button", {
          type: "button",
          text: "×",
          title: "Remove this batch",
          style: { background: "transparent", border: "0", color: "#ff8b8b", cursor: "pointer", fontSize: "14px", padding: "0 4px", lineHeight: "1" },
        });
        rm.addEventListener("click", onRemove);
        head.append(rm);
      }
      card.append(head);
      (batch.items || []).forEach((it) => {
        card.append(make("div", {
          style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "2px 0", borderTop: "1px solid var(--gx-edge)", fontSize: "11px" },
        },
        make("span", { style: { display: "inline-flex", alignItems: "center", gap: "6px", color: "var(--gx-text)" } },
          merchantUpgradeSmallIcon(merchantItemMeta(it.name)?.skin || it.name, 20),
          make("span", { text: merchantLootItemLabel(it.name) + (it.level ? ` +${it.level}` : "") + (it.q > 1 ? ` ×${it.q}` : "") + (it.tab ? ` (${it.tab})` : "") })),
        make("span", { text: `→ ${it.targetSlot || "bag"}`, style: { color: it.targetSlot ? "#ffd98a" : "var(--gx-dim)", fontWeight: "700", fontSize: "10px" } })));
      });
      return card;
    };

    if (merchantDeliverState.tab === "queue") {
      const staged = merchantDeliverState.queue;
      const saved = savedQueueRecord;
      if (staged.length) {
        body.append(make("div", { class: "pi-form-title", text: `Staged in Window (${staged.length})` }));
        staged.forEach((b, idx) => body.append(renderBatchCard(b, () => {
          merchantDeliverState.queue.splice(idx, 1);
          renderActive(panel);
        })));
      }
      if (saved && Array.isArray(saved.queue) && saved.queue.length) {
        const when = saved.requestedAt ? new Date(Number(saved.requestedAt)).toLocaleString() : "Saved";
        body.append(make("div", { class: "pi-form-title", text: `Saved Pending Queue (${saved.queue.length} · ${when})` }));
        saved.queue.forEach((b) => body.append(renderBatchCard(b, null)));
      }
      if (!staged.length && !(saved && saved.queue?.length)) {
        body.append(make("div", { class: "m3-production-empty", text: "Nothing queued yet. Use the Deliver tab to set up items for a character." }));
      }
      const last = merchantDeliverReadLastResult();
      if (last && !last.cleared) {
        const dt = last.completedAt ? new Date(Number(last.completedAt)).toLocaleString() : "";
        body.append(make("div", {
          style: {
            marginTop: "12px",
            padding: "8px 10px",
            borderRadius: "6px",
            border: "1px solid " + (last.ok ? "#245432" : "#5c2626"),
            background: last.ok ? "#142619" : "#2b1616",
            fontSize: "11px",
            color: last.ok ? "#8eff8e" : "#ff8b8b",
          },
          text: last.ok
            ? `Last delivery (${dt}): ` + ((last.summary || []).map((s) => `${s.target} (${s.sent} sent)`).join(", ") || "completed")
            : `Last delivery failed (${dt}): ${last.error || "unknown error"}`,
        }));
      }
      const actionRow = make("div", {
        style: {
          display: "flex",
          justifyContent: "flex-end",
          alignItems: "center",
          gap: "8px",
          marginTop: "10px",
          flexWrap: "wrap",
        },
      });
      if (staged.length) {
        actionRow.append(
          themedButton("CLEAR STAGED", () => {
            merchantDeliverState.queue = [];
            renderActive(panel);
          }, "normal"),
          themedButton(`🚀 GO NOW (${staged.length})`, () => {
            void merchantDeliverSendQueue(panel, merchantDeliverState.queue, true);
          }, "primary"),
        );
        body.append(actionRow);
      } else if (saved && saved.queue?.length) {
        actionRow.append(
          themedButton("CLEAR SAVED", () => void merchantDeliverClearSaved(panel, saved), "normal"),
          themedButton(`🚀 RUN SAVED QUEUE (${saved.queue.length})`, () => {
            void merchantDeliverSendQueue(panel, saved.queue, false);
          }, "primary"),
        );
        body.append(actionRow);
      }
      return;
    }

    const step = merchantDeliverState.step;
    const stepLabels = ["1. Source", "2. Items", "3. Character", "4. Slots"];
    const stepBar = make("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "10px", alignItems: "center" } });
    stepLabels.forEach((lbl, idx) => {
      const sNum = idx + 1;
      const active = step === sNum;
      const done = step > sNum;
      stepBar.append(make("span", {
        text: lbl,
        style: {
          padding: "2px 8px",
          borderRadius: "999px",
          fontSize: "10px",
          fontWeight: active ? "700" : "500",
          color: active ? "#ffd98a" : done ? "#8eff8e" : "var(--gx-dim)",
          border: "1px solid " + (active ? "#ccaa22" : done ? "#2f6b36" : "var(--gx-edge)"),
          background: active ? "rgba(74, 53, 24, 0.55)" : done ? "rgba(22, 60, 28, 0.45)" : "var(--gx-card)",
        },
      }));
    });
    body.append(stepBar);

    if (step === 1) {
      body.append(
        make("div", { class: "pi-headline", text: "Choose Item Source" }),
        make("div", { class: "pi-sub", text: "Click a source to pick items from it." }),
      );
      const grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "12px", marginTop: "12px" } });
      const invCount = merchantDeliverLoadSourceItems("inventory").length;
      const bankCount = merchantDeliverLoadSourceItems("bank").length;
      [
        ["inventory", "🎒", "Inventory", `Merchant's current bag · ${invCount} item(s)`],
        ["bank", "🏦", "Bank", `Synced bank snapshot · ${bankCount} item(s)`],
      ].forEach(([key, icon, title, subtitle]) => {
        const card = make("button", {
          type: "button",
          style: {
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            padding: "28px 16px",
            borderRadius: "8px",
            cursor: "pointer",
            background: "var(--gx-card)",
            border: "2px solid var(--gx-edge)",
            color: "var(--gx-text)",
          },
        },
        make("span", { text: icon, style: { fontSize: "28px" } }),
        make("span", { text: title, style: { fontSize: "15px", fontWeight: "700" } }),
        make("span", { text: subtitle, style: { fontSize: "10px", color: "var(--gx-dim)" } }));
        card.addEventListener("mouseenter", () => { card.style.borderColor = "#d6a844"; card.style.background = "rgba(74, 53, 24, 0.45)"; });
        card.addEventListener("mouseleave", () => { card.style.borderColor = "var(--gx-edge)"; card.style.background = "var(--gx-card)"; });
        card.addEventListener("click", () => {
          merchantDeliverState.source = key;
          merchantDeliverState.selectedKeys = new Set();
          merchantDeliverState.selectedItems = [];
          merchantDeliverState.assignments = {};
          merchantDeliverState.step = 2;
          renderActive(panel);
        });
        grid.append(card);
      });
      body.append(grid);
    } else if (step === 2) {
      const allItems = merchantDeliverLoadSourceItems(merchantDeliverState.source);
      const q = merchantDeliverState.search.trim().toLowerCase();
      const visible = q ? allItems.filter((it) => merchantLootItemLabel(it.name).toLowerCase().includes(q) || it.name.toLowerCase().includes(q)) : allItems;
      body.append(
        make("div", { class: "pi-headline", text: `Select Items from ${merchantDeliverState.source === "inventory" ? "Inventory" : "Bank"}` }),
        make("div", { class: "pi-sub", text: `Click one or more items (${merchantDeliverState.selectedKeys.size} selected).` }),
      );
      const search = make("input", {
        type: "search",
        placeholder: "Filter items by name...",
        value: merchantDeliverState.search,
        style: {
          width: "100%",
          boxSizing: "border-box",
          padding: "6px 8px",
          margin: "8px 0 10px",
          borderRadius: "4px",
          border: "1px solid var(--gx-edge)",
          background: "var(--gx-bg)",
          color: "var(--gx-text)",
          fontSize: "11px",
        },
      });
      search.addEventListener("input", () => {
        merchantDeliverState.search = search.value;
        const caret = search.selectionStart;
        renderActive(panel);
        const nextInput = content.querySelector("input[type='search']");
        if (nextInput) { nextInput.focus(); nextInput.setSelectionRange(caret, caret); }
      });
      body.append(search);
      const grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(165px, 1fr))", gap: "6px" } });
      if (!visible.length) {
        grid.append(make("div", { text: "No matching items found.", style: { color: "var(--gx-dim)", padding: "12px", fontSize: "11px" } }));
      } else {
        visible.forEach((it) => {
          const checked = merchantDeliverState.selectedKeys.has(it.key);
          const card = make("button", {
            type: "button",
            style: {
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 8px",
              borderRadius: "6px",
              cursor: "pointer",
              textAlign: "left",
              background: checked ? "rgba(74, 53, 24, 0.55)" : "var(--gx-card)",
              border: "1px solid " + (checked ? "#d6a844" : "var(--gx-edge)"),
              color: checked ? "#ffd98a" : "var(--gx-text)",
            },
          },
          merchantUpgradeSmallIcon(merchantItemMeta(it.name)?.skin || it.name, 26),
          make("span", { style: { display: "flex", flexDirection: "column", minWidth: "0", flex: "1" } },
            make("span", { text: merchantLootItemLabel(it.name) + (it.level ? ` +${it.level}` : ""), style: { fontSize: "11px", fontWeight: "600", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }),
            make("span", { text: `${it.q > 1 ? "×" + it.q + " · " : ""}${it.tab}${it.locked ? " · locked" : ""}`, style: { fontSize: "9px", color: "var(--gx-dim)" } }),
          ),
          make("span", { text: checked ? "✓" : "", style: { color: "#ffd98a", fontWeight: "800", fontSize: "12px", width: "12px" } }));
          card.addEventListener("click", () => {
            if (merchantDeliverState.selectedKeys.has(it.key)) {
              merchantDeliverState.selectedKeys.delete(it.key);
              merchantDeliverState.selectedItems = merchantDeliverState.selectedItems.filter((x) => x.key !== it.key);
            } else {
              merchantDeliverState.selectedKeys.add(it.key);
              merchantDeliverState.selectedItems.push(it);
            }
            renderActive(panel);
          });
          grid.append(card);
        });
      }
      body.append(grid);
      const nextBtn = themedButton(`NEXT (${merchantDeliverState.selectedKeys.size}) →`, () => {
        if (!merchantDeliverState.selectedItems.length) return;
        merchantDeliverState.step = 3;
        renderActive(panel);
      }, "primary");
      nextBtn.disabled = merchantDeliverState.selectedItems.length === 0;
      renderFooter(
        [themedButton("← BACK", () => { merchantDeliverState.step = 1; renderActive(panel); }, "normal")],
        [nextBtn],
      );
    } else if (step === 3) {
      body.append(
        make("div", { class: "pi-headline", text: "Choose Recipient Character" }),
        make("div", { class: "pi-sub", text: `Click a character to assign the ${merchantDeliverState.selectedItems.length} selected item(s).` }),
      );
      const grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "10px", marginTop: "12px" } });
      TEAM.filter((m) => m.name !== MERCHANT_NAME).forEach((member) => {
        const mState = stateFor(member.name) || {};
        const cState = characterStateFor(member.name) || {};
        const lvl = cState.level || mState.level || "?";
        const card = make("button", {
          type: "button",
          style: {
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "6px",
            padding: "20px 12px",
            borderRadius: "8px",
            cursor: "pointer",
            background: "var(--gx-card)",
            border: "2px solid var(--gx-edge)",
            color: "var(--gx-text)",
          },
        },
        make("span", { text: member.role, style: { fontSize: "10px", fontWeight: "700", color: member.color, letterSpacing: "0.5px" } }),
        make("span", { text: member.name, style: { fontSize: "14px", fontWeight: "700" } }),
        make("span", { text: `Lv.${lvl}`, style: { fontSize: "10px", color: "var(--gx-dim)" } }));
        card.addEventListener("mouseenter", () => { card.style.borderColor = "#d6a844"; card.style.background = "rgba(74, 53, 24, 0.45)"; });
        card.addEventListener("mouseleave", () => { card.style.borderColor = "var(--gx-edge)"; card.style.background = "var(--gx-card)"; });
        card.addEventListener("click", () => {
          merchantDeliverState.targetChar = member.name;
          merchantDeliverState.assignments = {};
          merchantDeliverState.step = 4;
          renderActive(panel);
        });
        grid.append(card);
      });
      body.append(grid);
      renderFooter(
        [themedButton("← BACK", () => { merchantDeliverState.step = 2; renderActive(panel); }, "normal")],
        [],
      );
    } else if (step === 4) {
      const targetName = merchantDeliverState.targetChar;
      const targetState = characterStateFor(targetName);
      const charSlots = targetState?.equipment?.slots || targetState?.equipment || targetState?.slots || {};
      const itemByKey = new Map(merchantDeliverState.selectedItems.map((it) => [it.key, it]));
      const assignedKeys = new Set(Object.values(merchantDeliverState.assignments).filter(Boolean));
      const unassigned = merchantDeliverState.selectedItems.filter((it) => !assignedKeys.has(it.key));

      body.append(
        make("div", { class: "pi-headline", text: `Assign Slots on ${targetName}` }),
        make("div", { class: "pi-sub", text: "Drag items into equipment slots below (unassigned items go to bag)." }),
      );

      const tray = make("div", {
        style: {
          display: "flex",
          flexWrap: "wrap",
          gap: "6px",
          minHeight: "42px",
          padding: "7px",
          margin: "8px 0 10px",
          borderRadius: "6px",
          border: "1px dashed var(--gx-tint-edge)",
          background: "var(--gx-bg)",
        },
      });
      if (!unassigned.length) {
        tray.append(make("span", { text: "All selected items are assigned to slots.", style: { fontSize: "10px", color: "#8eff8e", alignSelf: "center" } }));
      } else {
        unassigned.forEach((it) => {
          const chip = make("div", {
            draggable: "true",
            title: "Drag into an equipment slot below",
            style: {
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "4px 8px",
              borderRadius: "5px",
              border: "1px solid #d6a844",
              background: "rgba(74, 53, 24, 0.55)",
              color: "#ffd98a",
              fontSize: "11px",
              cursor: "grab",
              userSelect: "none",
            },
          },
          merchantUpgradeSmallIcon(merchantItemMeta(it.name)?.skin || it.name, 20),
          make("span", { text: merchantLootItemLabel(it.name) + (it.level ? ` +${it.level}` : "") }));
          chip.addEventListener("dragstart", (ev) => {
            ev.dataTransfer.setData("text/plain", it.key);
            ev.dataTransfer.effectAllowed = "move";
          });
          tray.append(chip);
        });
      }
      body.append(make("div", { class: "pi-form-title", text: `Delivery Tray (${unassigned.length} unassigned)` }), tray);

      const slotGrid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(4, 68px)", gap: "5px", justifyContent: "center" } });
      MERCHANT_DELIVER_SLOTS.forEach(([slotId, slotLabel]) => {
        const assignedKey = merchantDeliverState.assignments[slotId] || null;
        const assignedItem = assignedKey ? itemByKey.get(assignedKey) : null;
        const currentEquipped = charSlots[slotId] || null;
        const describe = (item) => merchantLootItemLabel(item.name) + (item.level ? ` +${item.level}` : "");
        const slotEl = make("div", {
          title: slotLabel + (assignedItem ? `: ${describe(assignedItem)}` : "") +
            (currentEquipped?.name ? `\nWorn now: ${describe(currentEquipped)}` : assignedItem ? "" : ": empty"),
          style: {
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: "68px",
            height: "68px",
            border: (assignedItem ? "2px solid #d6a844" : "1px solid var(--gx-edge)"),
            background: assignedItem ? "rgba(74, 53, 24, 0.55)" : "rgba(0, 0, 0, 0.7)",
          },
        });
        const shown = assignedItem || (currentEquipped?.name ? currentEquipped : null);
        if (shown) {
          const icon = merchantUpgradeSmallIcon(merchantItemMeta(shown.name)?.skin || shown.name, 42);
          icon.style.opacity = assignedItem ? "1" : "0.38";
          slotEl.append(icon);
          if (shown.level) slotEl.append(make("span", { text: `+${shown.level}`, style: { position: "absolute", left: "4px", bottom: "2px", fontSize: "11px", fontWeight: "700", color: assignedItem ? "#ffd98a" : "var(--gx-dim)", textShadow: "0 1px 2px #000" } }));
        } else {
          slotEl.append(make("span", { text: slotLabel, style: { fontSize: "9px", color: "#6d7290", textAlign: "center" } }));
        }
        if (assignedItem) {
          const rm = make("button", {
            type: "button",
            text: "×",
            title: "Move back to tray",
            style: { position: "absolute", right: "0", top: "0", background: "rgba(0,0,0,.65)", border: "0", color: "#ff8b8b", cursor: "pointer", padding: "0 5px 1px", fontSize: "14px", lineHeight: "1.1" },
          });
          rm.addEventListener("click", () => {
            delete merchantDeliverState.assignments[slotId];
            renderActive(panel);
          });
          slotEl.append(rm);
        }
        slotEl.addEventListener("dragover", (ev) => {
          ev.preventDefault();
          ev.dataTransfer.dropEffect = "move";
          slotEl.style.borderColor = "var(--gx-lime)";
        });
        slotEl.addEventListener("dragleave", () => {
          slotEl.style.borderColor = assignedItem ? "#d6a844" : "var(--gx-edge)";
        });
        slotEl.addEventListener("drop", (ev) => {
          ev.preventDefault();
          const key = ev.dataTransfer.getData("text/plain");
          if (!itemByKey.has(key)) return;
          Object.keys(merchantDeliverState.assignments).forEach((s) => {
            if (merchantDeliverState.assignments[s] === key) delete merchantDeliverState.assignments[s];
          });
          merchantDeliverState.assignments[slotId] = key;
          renderActive(panel);
        });
        slotGrid.append(slotEl);
      });
      body.append(make("div", { class: "pi-form-title", text: `Worn by ${targetName}` }), slotGrid);

      const actionRow = make("div", {
        style: {
          display: "grid",
          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
          gap: "8px",
          marginTop: "12px",
        },
      });
      const queueAnotherBtn = make("button", {
        type: "button",
        style: {
          padding: "10px",
          borderRadius: "6px",
          cursor: "pointer",
          background: "var(--gx-tint)",
          border: "1px solid var(--gx-lime)",
          color: "var(--gx-lime)",
          fontSize: "12px",
          fontWeight: "700",
        },
      }, "➕ Queue Another Character");
      queueAnotherBtn.addEventListener("click", () => {
        const batch = merchantDeliverCommitBatch();
        merchantDeliverResetDraft();
        renderActive(panel);
        statusNode(panel, `Queued ${batch.items.length} item(s) for ${batch.targetChar}. Pick the next source!`);
      });
      const goNowBtn = make("button", {
        type: "button",
        style: {
          padding: "10px",
          borderRadius: "6px",
          cursor: "pointer",
          background: "#1a2f1a",
          border: "1px solid #44bb44",
          color: "#8eff8e",
          fontSize: "12px",
          fontWeight: "700",
        },
      }, "🚀 Go Now");
      goNowBtn.addEventListener("click", () => {
        merchantDeliverCommitBatch();
        void merchantDeliverSendQueue(panel, merchantDeliverState.queue, true);
      });
      actionRow.append(queueAnotherBtn, goNowBtn);
      body.append(actionRow);

      renderFooter(
        [themedButton("← BACK", () => { merchantDeliverState.step = 3; renderActive(panel); }, "normal")],
        [],
      );
    }
  }
  const MERCHANT_EVENT_SCHEDULE = [
    ["A/B Testing", "Daily pool · 8m · joinable team battle"],
    ["Goo Brawl", "Daily pool · 9m · joinable goo fight"],
    ["Giga Crab (crabxx)", "Daily pool · 40m · joinable boss"],
    ["Witch's Cipher", "Daily (2x/day 06:00 & 18:00 in Halloween) · 28m (20m gather)"],
    ["Franky", "Nightly pool · 40m · joinable boss"],
    ["Ice Golem", "Nightly pool (00:00 daily in Holiday Season) · 40m · joinable boss"],
    ["Headless Horseman", "Halloween nightly 00:00 · 40m · joinable boss"],
    ["Graveyard Rising", "Halloween repeat · every 2h at :30 · 10m"],
    ["Cave of Many Dreams", "Daily at Dorr · 24m · 3-player party · 10× XP"],
  ];
  function merchantAnniversaryContext() {
    const context = merchantLootContext();
    const settings = context.settings;
    const defaults = { enabled: false, autoVisit: false, autoCraft: false, autoOpen: false, autoCompound: false, visitEveryMs: 15 * 60 * 1000, craftRecipe: "sixcake", openItem: "sixcake", minimumFreeSlots: 3, reserveGold: 350000 };
    settings.anniversary = isObject(settings.anniversary) ? settings.anniversary : {};
    Object.entries(defaults).forEach(([key, value]) => { if (settings.anniversary[key] === undefined || settings.anniversary[key] === null) settings.anniversary[key] = value; });
    settings.anniversary.compound = isObject(settings.anniversary.compound) ? settings.anniversary.compound : {};
    if (!settings.anniversary.compound.itemName) settings.anniversary.compound.itemName = "guestbook";
    if (!settings.anniversary.compound.scrollName) settings.anniversary.compound.scrollName = "cscroll2";
    if (settings.anniversary.compound.previewOnly === undefined) settings.anniversary.compound.previewOnly = true;
    const holidayDefaults = { enabled: true, checkEveryMs: 2 * 60 * 1000, maxRunMs: 10 * 60 * 1000, minimumExchanges: 20, items: { ornament: "ornaments", candycane: "santa", mistletoe: "mistletoe" }, reserves: {} };
    settings.holidayExchange = isObject(settings.holidayExchange) ? settings.holidayExchange : {};
    Object.entries(holidayDefaults).forEach(([key, value]) => { if (settings.holidayExchange[key] === undefined || settings.holidayExchange[key] === null) settings.holidayExchange[key] = isObject(value) ? { ...value } : value; });
    settings.holidayExchange.reserves = isObject(settings.holidayExchange.reserves) ? settings.holidayExchange.reserves : {};
    return context;
  }
  function merchantAnniversaryInventoryCounts() {
    const state = characterStateFor(MERCHANT_NAME) || {};
    const counts = {};
    (Array.isArray(state.inventory?.slots) ? state.inventory.slots : []).forEach((item) => {
      if (!item?.name) return;
      counts[item.name] = (counts[item.name] || 0) + Number(item.quantity === undefined ? (item.q === undefined ? 1 : item.q) : item.quantity) || 0;
    });
    return counts;
  }
  function merchantEventStatus(key) {
    const liveAnn = isObject(merchantLiveState?.anniversary) ? merchantLiveState.anniversary : {};
    if (key === "anniversary") {
      if (liveAnn.event?.active) return { live: true, label: liveAnn.event.live === false ? "Waiting" : "Live" };
      return { live: false, label: liveAnn.event ? "Closed" : "Off" };
    }
    const serverStatus = (typeof window !== "undefined" && window.S) || {};
    if (serverStatus[key]) return { live: true, label: "Live" };
    const meta = MERCHANT_EVENT_CATALOG[key];
    if (key === "holidayseason") {
      const endMs = meta?.endUtc ? Date.parse(meta.endUtc) : 0;
      if (endMs && Date.now() < endMs) return { live: true, label: "Active" };
    }
    if (key === "egghunt") return { live: false, label: "Hardcore / Seasonal", cls: "hardcore" };
    if (meta?.endUtc && Date.now() >= Date.parse(meta.endUtc)) return { live: false, label: "Ended" };
    return { live: false, label: "Off" };
  }
  function merchantAnniversaryStatusGrid() {
    const live = isObject(merchantLiveState?.anniversary) ? merchantLiveState.anniversary : {};
    const event = isObject(live.event) ? live.event : null;
    const inventory = merchantAnniversaryInventoryCounts();
    const counts = { ...inventory, ...(isObject(live.counts) ? live.counts : {}) };
    const liveText = !event ? "Not detected" : (!event.active ? "Closed" : (event.live === false ? "Waiting for live round" : "Live"));
    const target = event?.target || "—";
    const ticket = Number(live.ticket?.ms) > 0 ? Math.ceil(Number(live.ticket.ms) / 1000) + "s" : "none";
    const state = characterStateFor(MERCHANT_NAME) || {};
    const gold = live.gold ?? state.economy?.gold ?? state.gold ?? "—";
    const freeSlots = live.freeSlots ?? state.inventory?.free ?? "—";
    const lastAction = live.statusText || "No event action recorded";
    const goldNumber = Number(gold);
    const goldText = Number.isFinite(goldNumber) ? (Math.abs(goldNumber) >= 1000000 ? (goldNumber / 1000000).toFixed(1) + "M" : (Math.abs(goldNumber) >= 1000 ? (goldNumber / 1000).toFixed(1) + "K" : Math.round(goldNumber).toLocaleString())) : "—";
    const value = (label, text) => gxStat(label, safeText(text), "", "", true);
    const slices = ["slice_strawberry", "slice_citrus", "slice_honey", "slice_mint", "slice_blueberry", "slice_nightberry"].map((name) => counts[name] || 0).join(" / ");
    return make("div", { class: "ev-status" }, value("Event", liveText), value("Round", event?.round === undefined ? "—" : event.round), value("Featured player", target), value("Visit ticket", ticket), value("Cakes / gifts", (counts.sixcake || 0) + " / " + (counts.anniversarygift || 0)), value("Slices", slices), value("Gold / free slots", goldText + " / " + safeText(freeSlots)), value("Last action", lastAction));
  }
  const EVENT_TABS = [["holidayseason", "Holiday"], ["anniversary", "Anniversary"], ["halloween", "Halloween"], ["lunarnewyear", "Lunar NY"], ["valentines", "Valentines"], ["egghunt", "Egg Hunt"], ["schedule", "Schedule"]];
  /** What an event is about, whether it runs, what it drops and how much of that the Merchant carries. */
  function merchantEventPage(key, counts) {
    const meta = MERCHANT_EVENT_CATALOG[key], status = merchantEventStatus(key), end = Date.parse(meta.endUtc || ""), rates = new Map(meta.drops.filter((drop) => drop[2]).map(([, rate, id]) => [id, rate]));
    const when = end ? (Date.now() < end ? "Ends in " + merchantDuration(end - Date.now()) + " · " : "Ended ") + new Date(end).toLocaleString([], { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
    return make("div", { class: "ev-page" },
      make("div", { class: "ev-head" }, make("span", { class: "ev-icon", text: meta.icon }), make("div", {}, gxLine(make("strong", { text: meta.name }), gxPill(status.label, status.live ? "green" : ""), when ? make("span", { class: "gx-label", text: when }) : null), make("p", { text: meta.summary }))),
      make("div", { class: "gx-h", text: "In the Merchant's bags" }),
      make("div", { class: "ev-items" }, ...meta.items.map(([id, label]) => make("div", { class: "gx-item" }, gxPicture(id, 36), make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: label }), make("small", { text: rates.has(id) ? "Drops " + rates.get(id) : "" })), make("b", { class: counts[id] ? "t-lime" : "t-dim", text: formatNumber(counts[id] || 0) })))),
      meta.drops.some((drop) => !drop[2]) ? gxLine(make("span", { class: "gx-label", text: "Also drops:" }), ...meta.drops.filter((drop) => !drop[2]).map(([name, rate]) => gxPill(name + " " + rate, "sq"))) : null);
  }
  function renderMerchantAnniversary(content, panel) {
    const context = merchantAnniversaryContext(), c = context.settings.anniversary, h = context.settings.holidayExchange, compound = c.compound;
    const counts = { ...merchantAnniversaryInventoryCounts(), ...(isObject(merchantLiveState?.anniversary?.counts) ? merchantLiveState.anniversary.counts : {}) }, changed = () => { settingsDirty = true; };
    const toggle = (on, label) => { const button = gxSwitch(on, () => { button.on = !button.on; button.classList.toggle("on", button.on); button.setAttribute("aria-checked", String(button.on)); changed(); }, label); button.on = Boolean(on); return button; };
    const field = (label, control) => { control.addEventListener("input", changed); control.addEventListener("change", changed); return make("label", { class: "ev-field" }, make("span", { text: label }), control); };
    const numberBox = (value, min, max, step = 1) => make("input", { class: "gx-input", type: "number", min: String(min), ...(max ? { max: String(max) } : {}), step: String(step), value: String(value) });
    const choice = (options, value) => { const select = make("select", { class: "gx-select" }, ...options.map(([id, label]) => make("option", { value: id, text: label }))); select.value = value; return select; };
    const card = (title, ...parts) => { const box = panelCard(title); box.append(...parts); return box; }, grid = (...parts) => make("div", { class: "ev-grid" }, ...parts);
    const row = (name, note) => make("div", { class: "ev-row" }, make("b", { text: name }), make("span", { text: note }));
    const holidayOn = toggle(h.enabled !== false, "Turn them in by himself (Jayson, Santa, Faith)"), minimum = numberBox(Math.max(10, Number(h.minimumExchanges) || 20), 10, 500), every = numberBox(Math.max(1, Math.round((Number(h.checkEveryMs) || 120000) / 60000)), 1, 120), longest = numberBox(Math.max(1, Math.round((Number(h.maxRunMs) || 600000) / 60000)), 1, 60);
    const keep = Object.fromEntries(["ornament", "candycane", "mistletoe"].map((name) => [name, numberBox(Number(h.reserves?.[name]) || 0, 0)]));
    const holiday = merchantEventPage("holidayseason", counts);
    holiday.append(card("Turn-ins", holidayOn, grid(field("Min exchanges per trip", minimum), field("Check every (min)", every), field("Longest run (min)", longest), field("Keep ornaments", keep.ornament), field("Keep candy canes", keep.candycane), field("Keep mistletoe", keep.mistletoe))),
      card("Where", make("div", { class: "ev-rows" }, ...MERCHANT_EVENT_CATALOG.holidayseason.npcs.map((line) => row(...line.split(" — "))))));

    const enabled = toggle(c.enabled, "Event automation"), visit = toggle(c.autoVisit, "Visit the featured player"), craft = toggle(c.autoCraft, "Craft the chosen recipe"), open = toggle(c.autoOpen, "Open the chosen reward"), autoCompound = toggle(c.autoCompound, "Try the event compound");
    const interval = numberBox(Math.max(1, Math.round(Number(c.visitEveryMs) / 60000)), 1, 1440), reserve = numberBox(Number(c.reserveGold) || 0, 0, 0, 1000), slots = numberBox(Number(c.minimumFreeSlots) || 3, 1, 40);
    const recipe = choice(MERCHANT_EVENT_CATALOG.anniversary.recipes, c.craftRecipe), openItem = choice([["sixcake", "Six-Flavor Cake"], ["anniversarygift", "Anniversary Gift"]], c.openItem);
    const compoundItem = choice([["guestbook", "Guestbook"], ["keepsakependant", "Keepsake Pendant"], ["pendant", "Pendant (old)"]], compound.itemName), scroll = make("input", { class: "gx-input", value: String(compound.scrollName || "cscroll2") }), preview = toggle(compound.previewOnly !== false, "Only preview the compound (recommended)");
    const status = make("div", {}, merchantAnniversaryStatusGrid()), action = (label, operation, extra, kind = "") => gxButton(label, () => sendMerchantAction(panel, "anniversary", { operation, ...extra?.() }), kind);
    const refresh = gxButton("Refresh status", async () => { try { await readMerchantLiveState(); status.replaceChildren(merchantAnniversaryStatusGrid()); statusNode(panel, "Event status refreshed."); } catch (error) { statusNode(panel, error.message || "Unable to refresh event status.", true); } });
    const overview = merchantEventPage("anniversary", counts);
    overview.append(make("div", { class: "gx-h", text: "Right now" }), status, gxLine(refresh));
    const automation = make("div", { class: "ev-page" }, card("What he does by himself", grid(enabled, visit, craft, open, autoCompound)), card("Limits", grid(field("Act every (min)", interval), field("Gold to keep", reserve), field("Free slots to keep", slots))));
    const crafting = make("div", { class: "ev-page" }, card("Craft and open", grid(field("Recipe", recipe), field("Reward to open", openItem)), gxLine(action("Craft recipe", "craft", () => ({ recipe: recipe.value })), action("Open reward", "open", () => ({ item: openItem.value })), action("Visit featured player", "visit"))),
      card("Compound", grid(field("Item", compoundItem), field("Scroll", scroll)), preview, make("div", { class: "gx-label", text: "A preview only calculates the chance. It uses up no copies and no scrolls." }), gxLine(action("Preview compound", "preview"), action("Compound now", "compound"))));
    const parts = gxPages("gx-chips", "merchant-events-part", [["status", "Overview", false, overview], ["auto", "Automation", false, automation], ["craft", "Craft & Compound", false, crafting]]);
    const anniversary = make("div", { class: "ev-page" }, make("div", { style: { justifySelf: "start" } }, parts.bar), overview, automation, crafting);

    const halloween = merchantEventPage("halloween", counts);
    halloween.append(card("What happens", make("div", { class: "ev-rows" }, ...MERCHANT_EVENT_CATALOG.halloween.details.map((line) => { const at = line.indexOf(": "); return row(line.slice(0, at), line.slice(at + 2)); }))));
    const schedule = make("div", { class: "ev-page" }, make("div", { class: "gx-label", text: "Times are on the realm clock: dailies at 13:00 and 20:00, nightlies at 23:00, plus what the season changes." }), make("div", { class: "ev-rows ev-two" }, ...MERCHANT_EVENT_SCHEDULE.map(([name, info]) => row(name, info))));
    const page = { holidayseason: holiday, anniversary, halloween, schedule }, list = EVENT_TABS.map(([key, label]) => [key, (MERCHANT_EVENT_CATALOG[key]?.icon || "🕒") + " " + label, key !== "schedule" && merchantEventStatus(key).live, page[key] || merchantEventPage(key, counts)]);

    const save = gxButton("Apply & Save", async () => {
      try {
        const fresh = merchantAnniversaryContext(), nextSettings = fresh.settings, next = nextSettings.anniversary, nextHol = nextSettings.holidayExchange;
        Object.assign(next, { enabled: enabled.on, autoVisit: visit.on, autoCraft: craft.on, autoOpen: open.on, autoCompound: autoCompound.on, visitEveryMs: Math.max(1, Math.min(1440, Number(interval.value) || 15)) * 60000, craftRecipe: recipe.value || "sixcake", openItem: openItem.value || "sixcake", reserveGold: Math.max(0, Number(reserve.value) || 0), minimumFreeSlots: Math.max(1, Math.min(40, Number(slots.value) || 3)) });
        Object.assign(next.compound, { itemName: compoundItem.value || "guestbook", scrollName: String(scroll.value || "cscroll2").trim(), previewOnly: preview.on });
        Object.assign(nextHol, { enabled: holidayOn.on, minimumExchanges: Math.max(10, Math.min(500, Number(minimum.value) || 20)), checkEveryMs: Math.max(1, Math.min(120, Number(every.value) || 2)) * 60000, maxRunMs: Math.max(1, Math.min(60, Number(longest.value) || 10)) * 60000 });
        nextHol.reserves = { ...(isObject(nextHol.reserves) ? nextHol.reserves : {}), ...Object.fromEntries(Object.entries(keep).map(([name, box]) => [name, Math.max(0, Number(box.value) || 0)])) };
        await writeEntries({ [MERCHANT_SETTINGS_KEY]: { ...fresh.wrapper, version: fresh.wrapper.version || 1, updatedAt: Date.now(), settings: nextSettings } });
        const ack = await sendMerchantSettingsApply(panel, "anniversary");
        settingsDirty = false;
        renderActive(panel);
        if (ack?.ok) statusNode(panel, "Events settings saved and applied to the Merchant runtime.");
      } catch (error) { statusNode(panel, error.message || "Unable to save event settings.", true); }
    }, "go");
    const main = make("div", { class: "gx-main" }, ...list.map((entry) => entry[3])), tabs = gxPages("gx-line-tabs", "merchant-anniversary", list, (key) => { save.hidden = !["holidayseason", "anniversary"].includes(key); });
    content.append(make("div", { class: "gx-top" }, tabs.bar), main, make("div", { class: "gx-foot" }, make("span", { class: "gx-grow" }), gxButton("Close", () => panel.remove()), save));
    parts.show(gxTab["merchant-events-part"] || "status");
    tabs.show(gxTab["merchant-anniversary"] || list.find((entry) => entry[2])?.[0] || "holidayseason");
  }
  function merchantPontySelectedNames() { return Object.keys(merchantPontyDraft || {}).filter((name) => merchantPontyDraft[name] && merchantPontyKnownName(name)).sort((left, right) => merchantLootItemLabel(left).localeCompare(merchantLootItemLabel(right)) || left.localeCompare(right)); }
  /** "2.5m", "500k", "1b" or plain digits. Empty or nonsense is 0: no limit. */
  function merchantPontyGold(text) {
    const match = /^([\d.]+)([kmb]?)$/i.exec(String(text ?? "").replace(/[\s,_]/g, ""));
    return match ? Math.max(0, Math.round(Number(match[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[match[2].toLowerCase()] || 1)) || 0) : 0;
  }
  function merchantPontyShort(value) {
    const gold = Number(value) || 0, step = [[1e9, "b"], [1e6, "m"], [1e3, "k"]].find(([size]) => gold >= size);
    return step ? Number((gold / step[0]).toFixed(2)) + step[1] : String(gold);
  }
  function merchantPontyLoadDraft(ponty) {
    const limits = new Map(ponty.limits.map((limit) => [limit.name, limit]));
    merchantPontyDraft = Object.fromEntries(ponty.items.map((name) => [name, { keep: Number(limits.get(name)?.keep) || 0, maxPrice: Number(limits.get(name)?.maxPrice) || 0, always: Boolean(limits.get(name)?.always) }]));
    merchantPontyDraftScanAll = ponty.scanAllServers;
    merchantPontyDraftLimits = { dayLimit: Number(ponty.dayLimit) || 0, keepGold: Number(ponty.keepGold) || 0, sweepMinutes: Math.max(1, Number(ponty.sweepMinutes) || 15) };
  }
  function merchantPontyDraftSettings() {
    const items = merchantPontySelectedNames();
    return { items, scanAllServers: !!merchantPontyDraftScanAll, ...merchantPontyDraftLimits,
      limits: items.map((name) => ({ name, ...merchantPontyDraft[name] })).filter((limit) => limit.keep || limit.maxPrice || limit.always) };
  }
  /** Bag of the Merchant plus bank, every level counted: the number the Merchant himself goes by. */
  function merchantPontyOwned() {
    const counts = {}, bump = (item) => { const key = itemKey(item); if (key) counts[key] = (counts[key] || 0) + Math.max(1, Number(item.q ?? item.quantity) || 1); };
    const saved = entry("MerchantBankUI.BankSnapshot.v1")?.value || {};
    Object.keys(saved).filter((key) => /^items\d+$/.test(key) && Array.isArray(saved[key])).forEach((key) => saved[key].forEach(bump));
    (characterStateFor(MERCHANT_NAME)?.inventory?.slots || []).forEach(bump);
    return counts;
  }
  const merchantPontySpentToday = () => (entry(MERCHANT_NAME + ".MerchantPontyLog.spent")?.value?.entries || []).filter((item) => Date.now() - Number(item?.at) < 864e5).reduce((sum, item) => sum + (Number(item.gold) || 0), 0);
  const merchantPontyClock = (at) => new Date(Number(at)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  /** When the last sweep of all servers ended and the next one starts, for the title line. */
  function merchantPontySweepText() {
    const saved = isObject(merchantPontyContext().settings.ponty) ? merchantPontyContext().settings.ponty : {}, at = Number(entry(MERCHANT_NAME + ".MerchantPontyServerCycle.lastSweep")?.value?.at) || 0, running = entry(MERCHANT_NAME + ".MerchantPontyServerCycle.state")?.value;
    if (running?.servers?.length) return "Sweeping: server " + Math.min(running.servers.length, number(running.index) + 1) + " of " + running.servers.length;
    const next = at + Math.max(1, Number(saved.sweepMinutes) || 15) * 60000 - Date.now();
    return (at ? "Last sweep " + merchantPontyClock(at) : "No sweep yet") + (saved.scanAllServers ? next > 0 ? " · Next " + Math.ceil(next / 60000) + "m" : " · Next one is due" : "");
  }
  function merchantPontyLastBuy() {
    const runs = merchantPontyLogEntries().filter((record) => record.kind === "run"), last = runs.filter((record) => record.bought?.length).at(-1);
    if (!last) return null;
    const checks = runs.reduce((sum, record) => sum + (Number(record.count) || 1), 0), bought = runs.reduce((sum, record) => sum + (record.bought?.length || 0), 0);
    return { text: last.bought.map((item) => merchantLootItemLabel(itemKey(item)) + (item.level ? " +" + item.level : "") + (Number(item.q) > 1 ? " ×" + item.q : "") + " for " + merchantPontyLogNumber(item.price) + " g").join(", ") + (last.server ? " on " + last.server : "") + " (" + clockText(Number(last.at)) + ")",
      note: bought + " bought across " + formatNumber(checks) + " checks" };
  }
  /** Numbers that move by themselves. The rest of the buy list stays as it is, so scrolling and typing are never undone. */
  function merchantPontyTick(panel) {
    const pill = panel.querySelector(".pt-sweep");
    if (pill) pill.textContent = merchantPontySweepText();
    const body = panel.querySelector(".pt-items");
    if (!body) return false;
    const owned = merchantPontyOwned(), buy = merchantPontyLastBuy(), strip = body.querySelector(".pt-last");
    body.querySelectorAll("[data-ponty-owned]").forEach((node) => { node.textContent = "Have: " + formatNumber(owned[node.dataset.pontyOwned] || 0); });
    body.querySelector(".pt-spent").textContent = merchantPontyShort(merchantPontySpentToday()).toUpperCase() + " g";
    strip.hidden = !buy;
    if (buy) strip.querySelector("span").replaceChildren(make("b", { text: "Last Buy: " }), buy.text + " · " + buy.note);
    return true;
  }
  function merchantPontyExportData() { return { type: MERCHANT_PONTY_EXPORT_TYPE, version: 2, exportedAt: new Date().toISOString(), ...merchantPontyDraftSettings() }; }
  function merchantPontyParseImport(text) {
    let data;
    try { data = JSON.parse(String(text || "").trim()); } catch (_) { return { error: "That text is not valid JSON." }; }
    const source = Array.isArray(data) ? data : data && data.items;
    if (!Array.isArray(source)) return { error: "That JSON does not contain a Ponty item list." };
    const accepted = new Set(); let skipped = 0;
    source.forEach((name) => { name = String(name || "").trim(); if (merchantPontyKnownName(name)) accepted.add(name); else skipped++; });
    return { items: Array.from(accepted).sort((left, right) => merchantLootItemLabel(left).localeCompare(merchantLootItemLabel(right)) || left.localeCompare(right)), scanAllServers: typeof data?.scanAllServers === "boolean" ? data.scanAllServers : null, skipped,
      limits: Array.isArray(data?.limits) ? data.limits.filter((limit) => isObject(limit) && accepted.has(limit.name)) : null,
      numbers: Object.fromEntries(["dayLimit", "keepGold", "sweepMinutes"].filter((key) => Number.isFinite(data?.[key]) && data[key] >= 0).map((key) => [key, data[key]])) };
  }
  function merchantPontyLogEntries() {
    const record = entry(MERCHANT_PONTY_LOG_KEY);
    return Array.isArray(record?.value?.entries) ? record.value.entries.filter((item) => isObject(item)) : [];
  }
  function merchantPontyLogNumber(value) { const result = Number(value); return Number.isFinite(result) ? Math.round(result).toLocaleString("en-US") : "?"; }
  function merchantPontyLogItemText(item) { return merchantLootItemLabel(itemKey(item) || "?") + (item?.level ? " +" + item.level : "") + (Number(item?.q) > 1 ? " x" + item.q : "") + (item?.price ? " (" + merchantPontyLogNumber(item.price) + " g)" : "") + (item?.error ? " - " + item.error : ""); }
  function merchantPontyLogItemsText(items, total) { const list = (Array.isArray(items) ? items : []).map(merchantPontyLogItemText).join(", "); return total > (items || []).length ? list + ", +" + (total - items.length) + " more" : list; }
  function merchantPontyLogClass(record) {
    if (record.kind === "event") return record.level === "warning" ? "warn" : "event";
    if (record.outcome === "error" || record.outcome === "interrupted" || record.failed?.length) return "error";
    if (record.bought?.length) return "ok";
    if (record.outcome === "skipped" || record.unaffordable?.length || record.inventoryFull || record.bank?.skipped) return "warn";
    return "quiet";
  }
  function merchantPontyLogSummary(record) {
    if (record.kind === "event") return record.text || "Ponty sweep event";
    const count = Number(record.count) || 1;
    if (record.outcome === "error") return "Check failed: " + (record.reason || "unknown error");
    if (record.outcome === "interrupted") return "Check interrupted: " + (record.reason || "merchant job stopped");
    if (record.outcome === "skipped") return "Skipped: " + (record.reason || "nothing to do");
    if (record.bought?.length) return "Bought " + record.bought.length + " listing" + (record.bought.length === 1 ? "" : "s") + " for " + merchantPontyLogNumber((record.bought || []).reduce((total, item) => total + (Number(item.price) || 0), 0)) + " gold (Ponty had " + (record.listings || 0) + ")";
    if (record.failed?.length) return "Could not buy " + record.failed.length + " listing" + (record.failed.length === 1 ? "" : "s") + " (Ponty had " + (record.listings || 0) + ")";
    if (record.wantedCount) return record.wantedCount + " of Ponty's " + (record.listings || 0) + " listings on the buy list, none bought";
    return (count > 1 ? "Scanned " + count + " times" : "Scanned") + ": Ponty had " + (record.listings || 0) + " listings, " + (record.skipped?.length ? record.skipped.length + " on the buy list left because of your limits" : "none on the buy list");
  }
  function merchantPontyLogDetails(record) {
    if (record.kind !== "run") return [];
    const lines = [];
    if (record.bought?.length) lines.push(["Bought", merchantPontyLogItemsText(record.bought, record.bought.length), "ok"]);
    if (record.failed?.length) lines.push(["Failed", merchantPontyLogItemsText(record.failed, record.failed.length), "error"]);
    if (record.unaffordable?.length) lines.push(["Not affordable", merchantPontyLogItemsText(record.unaffordable, record.unaffordable.length), "warn"]);
    if (record.skipped?.length) lines.push(["Left", merchantPontyLogItemsText(record.skipped, record.skipped.length), ""]);
    if (record.inventoryFull) lines.push(["Inventory", "full - nothing more could be bought", "warn"]);
    if (!record.bought?.length && !record.failed?.length && !record.unaffordable?.length && record.wanted?.length) lines.push(["On the buy list", merchantPontyLogItemsText(record.wanted, record.wantedCount), ""]);
    if (record.bank) lines.push(["Bank", record.bank.trip ? "went to the bank; withdrew " + merchantPontyLogNumber(record.bank.withdrew || 0) : "needed " + merchantPontyLogNumber(record.bank.needed) + " more gold", Number(record.bank.withdrew) > 0 ? "" : "warn"]);
    if (record.goldBefore !== undefined && record.goldAfter !== undefined && record.goldBefore !== record.goldAfter) lines.push(["Gold", merchantPontyLogNumber(record.goldBefore) + " -> " + merchantPontyLogNumber(record.goldAfter), ""]);
    return lines;
  }
  function merchantPontyLogMatches(record) {
    if (merchantPontyLogFilter === "bought") return record.kind === "run" && record.bought?.length > 0;
    if (merchantPontyLogFilter === "problems") return ["error", "warn"].includes(merchantPontyLogClass(record));
    if (merchantPontyLogFilter === "sweeps") return record.kind === "event" || /sweep/.test(record.source || "");
    return true;
  }
  function merchantPontyLogText(entries) {
    return entries.map((record) => new Date(Number(record.at) || Date.now()).toLocaleString() + " [" + (record.source || record.kind || "ponty") + "] " + merchantPontyLogSummary(record)).join("\n");
  }
  /** Buttons that show one of several pages. The others only hide, so what was typed there stays. Each entry: id, label, whether it runs now, page. */
  function gxPages(kind, id, list, shown) {
    const bar = make("div", { class: kind, role: "tablist" }, ...list.map(([key, label, live]) => {
      const button = make("button", { type: "button", role: "tab" }, live ? make("i", { class: "ev-live", title: "Running now" }) : null, label);
      button.addEventListener("click", () => { show(key); const main = bar.closest(".pi-content")?.querySelector(".gx-main"); if (main) main.scrollTop = 0; });
      return button;
    }));
    const show = (key) => {
      gxTab[id] = key;
      list.forEach(([name, , , page], index) => { page.hidden = name !== key; bar.children[index].classList.toggle("on", name === key); bar.children[index].setAttribute("aria-selected", String(name === key)); });
      shown?.(key);
    };
    return { bar, show };
  }
  const gxLineTabs = (panel, id, list) => make("div", { class: "gx-line-tabs", role: "tablist" }, ...list.map(([tab, label, count]) => {
    const button = make("button", { type: "button", role: "tab", class: gxTab[id] === tab ? "on" : "" }, label, count === undefined ? null : make("b", { text: String(count) }));
    button.setAttribute("aria-selected", String(gxTab[id] === tab));
    button.addEventListener("click", () => { gxTab[id] = tab; renderActive(panel); });
    return button;
  }));
  const gxChips = (list, active, pick) => make("div", { class: "gx-chips" }, ...list.map(([id, label, count]) => {
    const button = make("button", { type: "button", class: id === active ? "on" : "" }, label, count === undefined ? null : make("b", { text: String(count) }));
    button.addEventListener("click", () => pick(id));
    return button;
  }));
  /** What is known of Ponty on every server: the servers of the game, and what the log has about each. */
  function merchantPontyServers() {
    const rows = new Map(), row = (name) => { if (!rows.has(name)) rows.set(name, { name, at: 0, listings: null, checks: 0, bought: 0, gold: 0, players: null }); return rows.get(name); };
    (Array.isArray(merchantLiveState?.servers) ? merchantLiveState.servers : []).forEach((server) => { row(SERVER_NAME(server.region, server.id)).players = server.players ?? null; });
    merchantPontyLogEntries().filter((record) => record.kind === "run" && record.server).forEach((record) => {
      const line = row(record.server), at = Number(record.lastAt || record.at) || 0;
      line.checks += Number(record.count) || 1;
      if (record.outcome === "ok" && at >= line.at) Object.assign(line, { at, listings: Number(record.listings) || 0 });
      (record.bought || []).forEach((item) => { line.bought += 1; line.gold += Number(item.price) || 0; });
    });
    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function renderMerchantPonty(content, panel) {
    const tab = gxTab["merchant-ponty"] ||= "items", context = merchantPontyContext();
    if (merchantPontyDraft === null) merchantPontyLoadDraft(context.settings.ponty);
    if (!merchantLiveState && !panel.pontyAsked) {
      panel.pontyAsked = true;
      readMerchantLiveState().then(() => { if (panel.isConnected && !dashboardEditorActive(panel)) renderActive(panel); }).catch(() => { });
    }
    gxSide(panel, make("span", { class: "gx-pill pt-sweep", text: merchantPontySweepText() }), gxButton("Sweep Now", () => sendMerchantAction(panel, "ponty"), "small"));
    content.append(make("div", { class: "gx-top" }, gxLineTabs(panel, "merchant-ponty", [["items", "Buy List", merchantPontySelectedNames().length], ["log", "Sweep & Buy Log"], ["servers", "Servers", merchantPontyServers().length]])));
    if (tab === "log") renderMerchantPontyLog(content, panel);
    else if (tab === "servers") renderMerchantPontyServers(content);
    else renderMerchantPontyItems(content, panel);
  }
  function renderMerchantPontyServers(content) {
    const rows = merchantPontyServers(), here = characterStateFor(MERCHANT_NAME), main = make("div", { class: "gx-main" }), at = here.identity?.server || {};
    main.append(rows.length ? gxTable(["Server", "Last look", "Ponty had", "Bought", "Players"], rows.map((row) => [
      gxLine(make("b", { text: row.name }), row.name === SERVER_NAME(at.region, at.id) ? gxPill("Merchant", "sq lime") : null), row.at ? ago(row.at) : "not in the log", row.listings === null ? "—" : row.listings + " listings",
      row.bought ? make("span", { class: "t-green", text: row.bought + " for " + merchantPontyShort(row.gold).toUpperCase() + " g" }) : "—", row.players === null ? "—" : String(row.players)]), "1.2fr 1.1fr 1fr 1.3fr .7fr")
      : make("div", { class: "gx-label", text: "No server is known yet. They appear after the first check." }), make("div", { class: "gx-label", text: "From the log, which keeps the newest checks. A sweep visits all of them; only the Merchant travels." }));
    content.append(main);
  }
  function renderMerchantPontyItems(content, panel) {
    const redraw = () => { settingsDirty = true; renderActive(panel); }, changed = () => { settingsDirty = true; };
    const main = make("div", { class: "gx-main pt-items" }), names = merchantPontySelectedNames(), limits = merchantPontyDraftLimits;
    const field = (label, box) => make("label", { class: "pt-field" }, label ? make("span", { text: label }) : null, box);
    const goldBox = (value, title, save) => {
      const box = make("input", { type: "text", inputmode: "decimal", value: value ? merchantPontyShort(value).toUpperCase() : "", placeholder: "No limit", title });
      box.addEventListener("input", () => { save(merchantPontyGold(box.value)); changed(); });
      box.addEventListener("change", () => { const gold = merchantPontyGold(box.value); box.value = gold ? merchantPontyShort(gold).toUpperCase() : ""; });
      return box;
    };
    const minutes = make("input", { type: "number", min: "1", max: "1440", value: String(limits.sweepMinutes), title: "Minutes between two sweeps", style: { width: "44px", flex: "none" } });
    minutes.addEventListener("input", () => { limits.sweepMinutes = Math.max(1, Math.min(1440, Math.floor(Number(minutes.value)) || 15)); changed(); });
    const toggle = (on, save, texts) => { const button = gxSwitch(on, () => { on = !on; button.classList.toggle("on", on); button.setAttribute("aria-checked", String(on)); button.lastChild.textContent = texts[on ? 1 : 0]; save(on); changed(); }, texts[on ? 1 : 0]); return button; };
    main.append(make("div", { class: "pt-cards" },
      make("div", { class: "pt-card" }, make("span", { text: "24h budget" }), field("", goldBox(limits.dayLimit, "Gold spent at Ponty within any 24 hours. 500k, 25m or 1b work too.", (gold) => { limits.dayLimit = gold; })), make("small", { title: "Items on Always are not counted" }, "Spent 24h: ", make("b", { class: "pt-spent" }))),
      make("div", { class: "pt-card" }, make("span", { text: "Gold reserve floor" }), field("", goldBox(limits.keepGold, "Bag and bank together never go below this", (gold) => { limits.keepGold = gold; })), make("small", { text: "Never drop below this, bag and bank" })),
      make("div", { class: "pt-card" }, make("span", { text: "Multi-server sweep" }), gxLine(toggle(merchantPontyDraftScanAll, (on) => { merchantPontyDraftScanAll = on; }, ["Off", "On"]), field("Every", minutes), "min"), make("small", { text: "Only the Merchant travels; the Trio stays" }))));
    const strip = make("div", { class: "pt-last", hidden: true }, make("span")), log = make("button", { type: "button", text: "View Log →" });
    log.addEventListener("click", () => { gxTab["merchant-ponty"] = "log"; renderActive(panel); });
    strip.append(log);
    const search = make("input", { type: "search", placeholder: "Search or add any item, also titled ones: shiny bow", value: merchantPontySearch }), more = make("div", { class: "pt-more", hidden: true }), list = make("div", { class: "pt-list" });
    const banked = new Set(names.filter((name) => merchantLootBankCount(name) > 0)), all = merchantPontyAllNames().filter((name) => !merchantPontyDraft[name]);
    const add = (name) => { merchantPontyDraft[name] = { keep: 0, maxPrice: 0, always: MERCHANT_PONTY_ALWAYS.includes(name) }; panel.pontyShow = name; merchantPontySearch = ""; merchantPontyShow = "all"; redraw(); };
    const filter = (open) => {
      const needle = merchantPontySearch.trim().toLowerCase(), fits = (name) => !needle || (merchantLootItemLabel(name) + " " + name).toLowerCase().includes(needle);
      list.querySelectorAll("[data-ponty-row]").forEach((row) => { const name = row.dataset.pontyRow; row.hidden = !fits(name) || merchantPontyShow === "always" && !merchantPontyDraft[name]?.always || merchantPontyShow === "bank" && !banked.has(name); });
      empty.hidden = Boolean(list.querySelector("[data-ponty-row]:not([hidden])"));
      more.hidden = !needle && !open;
      if (more.hidden) return more.replaceChildren();
      const found = all.filter(fits).concat(needle ? titledItemNames(needle).filter((name) => !merchantPontyDraft[name]) : []);
      more.replaceChildren(...found.map((name) => { const button = make("button", { type: "button" }, make("i", { text: "＋" }), merchantLootItemLabel(name), make("small", { text: name })); button.addEventListener("click", () => add(name)); return button; }));
      if (!found.length) more.append(make("div", { class: "gx-label", style: { padding: "9px 12px" }, text: "Everything that fits is on the list already." }));
    };
    const empty = make("div", { class: "gx-label", style: { padding: "14px" }, text: names.length ? "Nothing on the list fits." : "Nothing is on the buy list yet." });
    search.addEventListener("input", () => { merchantPontySearch = search.value; filter(false); });
    main.append(strip, make("div", { class: "pt-find" }, field("", search), gxButton("＋ Add Item", () => { search.focus(); filter(more.hidden || Boolean(merchantPontySearch.trim())); }),
      gxChips([["all", "All", names.length], ["always", "Always Buy", names.filter((name) => merchantPontyDraft[name].always).length], ["bank", "In Bank", banked.size]], merchantPontyShow, (id) => { merchantPontyShow = id; renderActive(panel); })), more);
    names.forEach((name) => {
      const draft = merchantPontyDraft[name], definition = gameCatalogItem(name)?.definition || gameCatalogItem(name) || {}, price = name.includes("@") ? 0 : (Number(definition.g) || 0) * (definition.cash ? 3 : 2);
      const row = make("div", { class: "pt-row" + (draft.always ? " is-always" : ""), "data-ponty-row": name });
      const keep = make("input", { type: "number", min: "0", step: "1", value: draft.keep ? String(draft.keep) : "", placeholder: "Any", title: "Buy only while you own fewer than this, bag and bank together", disabled: draft.always });
      keep.addEventListener("input", () => { draft.keep = Math.max(0, Math.floor(Number(keep.value)) || 0); changed(); });
      const most = goldBox(draft.maxPrice, "Most gold for one of them. Higher levels cost more.", (gold) => { draft.maxPrice = gold; });
      most.disabled = draft.always;
      const always = toggle(draft.always, (on) => { draft.always = keep.disabled = most.disabled = on; row.classList.toggle("is-always", on); }, ["OFF", "Always"]);
      always.title = "Bought every time it shows up, whatever the limits say, as long as there is gold for it";
      const bin = make("button", { type: "button", class: "pt-bin", title: "Take " + merchantLootItemLabel(name) + " off the list", text: "🗑" });
      bin.addEventListener("click", () => { merchantPontyDraft[name] = false; redraw(); });
      row.append(gxPicture(name, 34), make("div", { style: { minWidth: "0" }, title: name }, make("strong", { text: merchantLootItemLabel(name) }), make("small", {}, price ? merchantPontyShort(price).toUpperCase() + " each · " : "", make("span", { "data-ponty-owned": name }))), field("Own max:", keep), field("Max gold:", most), always, bin);
      list.append(row);
    });
    list.append(empty);
    main.append(list, make("div", { class: "gx-label", text: "He keeps what he buys. Titled items such as Shiny or Lucky are entries of their own; the plain entry does not buy them. An empty box means no limit; 500k, 25m and 1b work. Ponty sells a stack only whole, so one that goes over a limit is left. Missing gold is fetched from the bank." }));
    const io = make("div", { class: "m3-loot-io", style: { padding: "0 18px 10px" } }), ioArea = make("textarea", { spellcheck: false }), ioStatus = make("div", { class: "m3-loot-help" });
    const ioImport = themedButton("IMPORT TEXT", async () => {
      try {
        const parsed = merchantPontyParseImport(ioArea.value);
        if (parsed.error) throw new Error(parsed.error);
        const fresh = merchantPontyContext();
        Object.assign(fresh.settings.ponty, parsed.numbers, { items: parsed.items });
        if (parsed.limits) fresh.settings.ponty.limits = parsed.limits;
        if (parsed.scanAllServers !== null) fresh.settings.ponty.scanAllServers = parsed.scanAllServers;
        const ack = await merchantLootPersist(fresh.wrapper, fresh.settings, panel, "ponty");
        merchantPontyDraft = null;
        settingsDirty = false;
        renderActive(panel);
        if (ack?.ok) statusNode(panel, "Imported " + parsed.items.length + " Ponty items and applied them to the Merchant." + (parsed.skipped ? " " + parsed.skipped + " skipped." : ""));
      } catch (error) { ioStatus.textContent = error.message || "Unable to import Ponty items."; }
    });
    io.append(ioArea, ioStatus, ioImport, themedButton("CANCEL", () => io.classList.remove("is-open")));
    content.append(main, io, make("div", { class: "gx-foot" },
      gxButton("Export", async () => { const text = JSON.stringify(merchantPontyExportData(), null, 2); try { await merchantLootClipboardWrite(text); statusNode(panel, "Ponty item settings copied to the clipboard."); } catch (_) { ioArea.value = text; ioStatus.textContent = "Clipboard blocked. Copy the exported JSON below."; io.classList.add("is-open"); } }),
      gxButton("Import", async () => { try { ioArea.value = await merchantLootClipboardRead(); ioImport.click(); } catch (_) { ioArea.value = ""; ioStatus.textContent = "Clipboard read blocked. Paste the exported JSON below."; io.classList.add("is-open"); } }),
      make("span", { class: "gx-grow" }), gxButton("Close", () => panel.remove()),
      gxButton("Apply & Save", async () => {
        try {
          const fresh = merchantPontyContext();
          Object.assign(fresh.settings.ponty, merchantPontyDraftSettings());
          const ack = await merchantLootPersist(fresh.wrapper, fresh.settings, panel, "ponty");
          merchantPontyDraft = null;
          settingsDirty = false;
          renderActive(panel);
          if (ack?.ok) statusNode(panel, "Ponty item settings saved and applied to the Merchant runtime.");
        } catch (error) { statusNode(panel, error.message || "Unable to save Ponty item settings.", true); }
      }, "go")));
    filter(false);
    merchantPontyTick(panel);
  }
  function renderMerchantPontyLog(content, panel) {
    const entries = merchantPontyLogEntries(), main = make("div", { class: "gx-main" }), runs = entries.filter((record) => record.kind === "run"), count = (id) => { const before = merchantPontyLogFilter; merchantPontyLogFilter = id; const found = entries.filter(merchantPontyLogMatches).length; merchantPontyLogFilter = before; return found; };
    const checks = runs.reduce((total, record) => total + (Number(record.count) || 1), 0), items = runs.flatMap((record) => record.bought || []);
    main.append(gxLine(gxChips([["all", "All", entries.length], ["bought", "Bought", count("bought")], ["problems", "Problems", count("problems")], ["sweeps", "Sweeps", count("sweeps")]], merchantPontyLogFilter, (id) => { merchantPontyLogFilter = id; renderActive(panel); }), make("span", { class: "gx-grow" }),
      make("span", { class: "gx-label", text: formatNumber(checks) + " checks · " + items.length + " bought for " + merchantPontyShort(items.reduce((sum, item) => sum + (Number(item.price) || 0), 0)).toUpperCase() + " g" })));
    const shown = entries.filter(merchantPontyLogMatches).slice().reverse();
    if (!shown.length) main.append(make("div", { class: "gx-label", text: entries.length ? "No entries match this filter." : "Nothing logged yet. Every Ponty check adds an entry here." }));
    shown.forEach((record) => {
      main.append(make("div", { class: "pt-log " + merchantPontyLogClass(record) }, make("small", { text: [new Date(Number(record.at) || Date.now()).toLocaleString(), record.server, record.kind === "event" ? "sweep" : record.source || "auto", Number(record.count) > 1 ? "×" + record.count : ""].filter(Boolean).join(" · ") }),
        make("div", { text: merchantPontyLogSummary(record) }), ...merchantPontyLogDetails(record).map(([label, text, tone]) => make("small", { class: tone }, make("b", { text: label + ": " }), text))));
    });
    const clear = gxButton("Clear log", async () => {
      if (Date.now() - merchantPontyLogClearArmedAt > 4000) { merchantPontyLogClearArmedAt = Date.now(); clear.textContent = "Click again to clear"; return; }
      merchantPontyLogClearArmedAt = 0;
      await writeEntries({ [MERCHANT_PONTY_LOG_KEY]: { version: 1, entries: [] } });
      renderActive(panel);
      statusNode(panel, "Ponty log cleared.");
    });
    content.append(main, make("div", { class: "gx-foot" }, gxButton("Copy", async () => { try { await merchantLootClipboardWrite(merchantPontyLogText(entries)); statusNode(panel, "Ponty log copied to the clipboard."); } catch (_) { statusNode(panel, "Clipboard access is unavailable.", true); } }), clear, make("span", { class: "gx-grow" }), gxButton("Close", () => panel.remove())));
  }
  function merchantSettingValue(settings, field) { const value = getPath(settings, field.path); return value === undefined || value === null ? field.defaultValue : value; }
  function merchantConfigStorageKeyIncluded(key) {
    return typeof key === "string" && key.length <= 300 && !HIDDEN_KEY_PATTERN.test(key) &&
      (/^cstore_[A-Za-z0-9_-]+$/.test(key) || /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key));
  }
  function merchantConfigStorageKeyIsCommand(key) {
    return /\.(dashboardControl(?:Wolf)?|serverSwitch|serverSwitchAck|goldTransfer|settingsApplyRequest|controlRequest|inventoryControlRequest)$/.test(key) ||
      /^cstore_droid_(?:trio_server_switch|trio_dashboard_control|trio_server_ack|courier_gold_transfer|trio_runtime_control|trio_inventory_control|caracal_settings_apply)/.test(key);
  }
  function merchantConfigStorageExport() {
    const rawEntries = isObject(activeSnapshot?.entries) ? activeSnapshot.entries : {};
    const entries = {};
    Object.keys(rawEntries).sort().forEach((key) => {
      if (!merchantConfigStorageKeyIncluded(key) || merchantConfigStorageKeyIsCommand(key)) return;
      const raw = rawEntries[key];
      if (typeof raw !== "string") return;
      let value;
      try {
        value = JSON.parse(raw);
        if (value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 1 && Object.keys(value)[0] === "$raw") value = { $raw: raw };
      } catch (_) { value = { $raw: raw }; }
      entries[key] = value;
    });
    return { type: "adventureland-script-localstorage", version: 1, exportedAt: new Date().toISOString(), count: Object.keys(entries).length, entries };
  }
  async function merchantConfigStorageImport(text, panel) {
    let data;
    try { data = JSON.parse(String(text || "").trim()); } catch (_) { throw new Error("That text is not valid JSON."); }
    if (!isObject(data) || data.type !== "adventureland-script-localstorage" || !isObject(data.entries)) throw new Error("That JSON is not an EXPORT ALL file.");
    const serialized = {};
    let skipped = 0;
    Object.entries(data.entries).forEach(([key, value]) => {
      if (!merchantConfigStorageKeyIncluded(key) || merchantConfigStorageKeyIsCommand(key) || value === undefined) { skipped += 1; return; }
      if (value && isObject(value) && !Array.isArray(value) && Object.keys(value).length === 1 && typeof value.$raw === "string") serialized[key] = value.$raw;
      else serialized[key] = JSON.stringify(value);
    });
    if (!Object.keys(serialized).length) throw new Error("No importable script storage entries were found.");
    const response = await fetch(SYNC_ENDPOINT, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ set: serialized }), cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "Shared script storage rejected the import.");
    activeSnapshot = payload;
    const acknowledgement = await sendMerchantSettingsApply(panel, "configuration");
    return { imported: Object.keys(serialized).length, skipped, acknowledgement };
  }
  function renderMerchantConfig(content, panel) {
    const currentEntry = entry(MERCHANT_SETTINGS_KEY) || entrySuffix(".MerchantConfigUI.settings");
    let wrapper = isObject(currentEntry?.value) ? clone(currentEntry.value) : { version: 1 };
    let settings = isObject(wrapper.settings) ? clone(wrapper.settings) : {};
    const form = make("form", { class: "m3-body" });
    const save = async (nextSettings) => {
      const next = Object.assign({}, wrapper, { version: wrapper.version || 1, updatedAt: Date.now(), settings: nextSettings });
      statusNode(panel, "Saving Merchant V3 configuration...");
      await writeEntries({ [MERCHANT_SETTINGS_KEY]: next });
      const ack = await sendMerchantSettingsApply(panel, "configuration");
      wrapper = next;
      settings = nextSettings;
      settingsDirty = false;
      if (ack?.ok) statusNode(panel, "Merchant V3 configuration saved and applied to the Merchant runtime.");
    };
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const nextSettings = clone(settings) || {};
      try {
        form.querySelectorAll("[data-merchant-path]").forEach((input) => {
          const type = input.dataset.merchantType;
          if (/^(bossHunt|donation)\./.test(input.dataset.merchantPath) && type === "number" && (!input.value || !input.checkValidity())) {
            throw new Error("Enter a valid value for " + input.dataset.merchantPath);
          }
          const value = type === "boolean" ? input.checked : (type === "number" ? (input.value === "" ? undefined : Number(input.value)) : input.value);
          if (value !== undefined) setPath(nextSettings, input.dataset.merchantPath, value);
        });
        form.querySelectorAll("[data-merchant-json-path]").forEach((area) => {
          try { setPath(nextSettings, area.dataset.merchantJsonPath, JSON.parse(area.value || "[]")); } catch (_) { throw new Error("Fix invalid JSON in " + area.dataset.merchantJsonPath); }
        });
        await save(nextSettings);
      } catch (error) { statusNode(panel, error.message || "Unable to save Merchant V3 configuration.", true); }
    });
    const pages = [];
    MERCHANT_CONFIG_FIELDS.forEach((group) => {
      const block = make("section", { class: "m3-section" }, make("div", { class: "m3-title", text: group.title }));
      const grid = make("div", { class: "m3-grid" });
      group.fields.forEach((field) => {
        const current = merchantSettingValue(settings, field);
        let input;
        if (field.type === "select") {
          input = make("select", { "data-merchant-path": field.path, "data-merchant-type": field.numeric ? "number" : field.type });
          field.options.forEach(([value, label]) => input.append(make("option", { value, text: label })));
          input.value = String(current);
        } else {
          input = make("input", { type: field.type === "boolean" ? "checkbox" : "number", "data-merchant-path": field.path, "data-merchant-type": field.type });
          if (field.type === "boolean") input.checked = current === true || current === "true" || current === 1 || current === "1";
          else { input.value = current === undefined || current === null ? "" : String(current); input.min = field.min; input.max = field.max; input.step = field.step; }
        }
        input.addEventListener(field.type === "boolean" ? "change" : "input", () => { settingsDirty = true; });
        if (field.type === "boolean") grid.append(make("label", { class: "m3-check" }, input, make("span", { text: field.label + (field.stock && merchantLootBankCount(field.stock) ? " · " + merchantLootBankCount(field.stock).toLocaleString() + " in the bank" : "") })));
        else grid.append(make("label", { class: "m3-field" }, make("span", { text: field.label }), input));
      });
      if (group.help) block.append(make("div", { class: "m3-help", text: group.help }));
      block.append(grid);
      if (group.ledger === "boss") {
        const last = entry(MERCHANT_NAME + ".MerchantBoss.v1")?.value?.last;
        if (last) block.append(make("div", { class: "m3-help", text: "Last fight · " + last.boss + " · " + last.shots + " shots attempted · " + Number(last.spent).toLocaleString() + " gold reserved" }));
      }
      if (group.ledger === "donation") {
        const log = entry(MERCHANT_NAME + ".MerchantDonationLog.entries")?.value;
        const rates = entry(MERCHANT_NAME + ".MerchantDonationLog.rates")?.value;
        const donation = Object.fromEntries(group.fields.map((field) => [field.path.split(".")[1], merchantSettingValue(settings, field)]));
        block.append(make("div", { style: { color: donation.enabled ? "#ffd98a" : "var(--gx-text)", margin: "6px 0" },
          text: "Now: " + donationStatusText(donation, Number(characterStateFor(MERCHANT_NAME)?.level), log, rates, Number(settings.bank?.carryGold ?? 1000000)) }));
        const paid = Object.entries(rates?.servers || {}).sort(([, a], [, b]) => b.rate - a.rate || b.at - a.at);
        if (paid.length) block.append(make("div", { class: "m3-help", text: "XP per gold · " + paid.map(([name, row]) => name + ": " + Number(row.rate).toFixed(1)).join(" · ") +
          " · last checked " + new Date(Math.max(...paid.map(([, row]) => row.at))).toLocaleString() }));
        const total = Number(log?.spent || 0);
        const today = log?.day === new Date().toISOString().slice(0, 10) ? Number(log.today) : 0;
        block.append(make("div", { class: "m3-help", text: "Gold reserved · " + total.toLocaleString() + " total · " + today.toLocaleString() + " today" }));
        if (Array.isArray(log?.entries)) for (const row of log.entries.slice(-5).reverse()) {
          block.append(make("div", { class: "m3-help", text: new Date(row.at).toLocaleString() + " · " + row.server + " · " + row.status + " · " + Number(row.gold).toLocaleString() + " gold · " + Number(row.xp).toLocaleString() + " XP" }));
        }
      }
      form.append(block);
      pages.push([group.tab, block]);
    });
    const market = make("section", { class: "m3-section" });
    const addJson = (path, label, one) => {
      const area = make("textarea", { class: "m3-area", "data-merchant-json-path": path, "aria-label": label });
      const value = getPath(settings, path);
      area.value = JSON.stringify(Array.isArray(value) ? value : [], null, 2);
      area.addEventListener("input", () => { settingsDirty = true; });
      market.append(jsonTable(area, label, one));
    };
    addJson("market.listings", "Market listings", "listing");
    addJson("market.wishlists", "Wishlist", "wish");
    form.append(market);
    const io = make("section", { class: "m3-section" }, make("div", { class: "m3-title", text: "SCRIPT STORAGE" }));
    const ioArea = make("textarea", { class: "m3-area", spellcheck: false, "aria-label": "Import script storage JSON", "data-no-save": "" });
    const ioStatus = make("div", { class: "m3-help" });
    const exportAll = themedButton("EXPORT ALL", async () => {
      const dump = merchantConfigStorageExport();
      if (!dump.count) { statusNode(panel, "Nothing to export — no script data found in shared storage.", true); return; }
      const text = JSON.stringify(dump, null, 2);
      try { await merchantLootClipboardWrite(text); statusNode(panel, "Copied " + dump.count + " script storage entries to the clipboard."); }
      catch (_) { ioArea.value = text; ioStatus.textContent = "Clipboard blocked. Copy the exported JSON below."; }
    });
    const importAll = themedButton("IMPORT TEXT", async () => {
      try {
        const result = await merchantConfigStorageImport(ioArea.value, panel);
        ioStatus.textContent = "Imported " + result.imported + " entries" + (result.skipped ? ", " + result.skipped + " skipped (credentials and one-shot controls)." : ".") + (result.acknowledgement?.ok ? " Merchant applied saved settings." : " Reload the relevant characters to apply imported settings.");
        settingsDirty = false;
      } catch (error) { ioStatus.textContent = error.message || "Unable to import script storage."; }
    }, "primary");
    const importClipboard = themedButton("IMPORT FROM CLIPBOARD", async () => {
      try { ioArea.value = await merchantLootClipboardRead(); importAll.click(); }
      catch (_) { ioStatus.textContent = "Clipboard read blocked. Paste the exported JSON in the text area."; }
    });
    io.append(make("div", { class: "m3-help", text: "Exports and imports script-owned shared storage, skipping credentials and one-shot requests, like the in-game EXPORT ALL / IMPORT ALL controls." }), make("div", { class: "m3-actions" }, exportAll, importClipboard), ioArea, make("div", { class: "m3-actions" }, importAll), ioStatus);
    form.append(io);
    const reset = themedButton("Reset Defaults", async () => {
      if (!window.confirm("Put every Merchant setting back to its default?")) return;
      try { const ack = await sendMerchantSettingsApply(panel, "configuration", "resetDefaults"); if (ack?.ok) { activeSnapshot = await readSnapshot(); settingsDirty = false; renderActive(panel); statusNode(panel, "Merchant defaults restored and applied to the Merchant runtime."); } } catch (error) { statusNode(panel, error.message || "Unable to reset the Merchant defaults.", true); }
    });
    content.append(form);
    const [note, discard] = sectionNav("merchant-config", form, [...pages, ["Market data", market], ["Script storage", io]], panel);
    footer(panel, note, reset, discard, themedButton("Apply & Save", () => form.requestSubmit(), "primary"));
  }
  function mapGeometryBounds(geom) {
    if (!geom) return null;
    const tiles = Array.isArray(geom.tiles) ? geom.tiles : [];
    const placements = Array.isArray(geom.placements) ? geom.placements : [];
    let minX = Number.isFinite(Number(geom.min_x)) ? Number(geom.min_x) : Infinity;
    let minY = Number.isFinite(Number(geom.min_y)) ? Number(geom.min_y) : Infinity;
    let maxX = Number.isFinite(Number(geom.max_x)) ? Number(geom.max_x) : -Infinity;
    let maxY = Number.isFinite(Number(geom.max_y)) ? Number(geom.max_y) : -Infinity;
    placements.forEach((tile) => {
      const def = tiles[tile[0]];
      const tw = Math.max(1, Number(def?.[3]) || 32);
      const th = Math.max(1, Number(def?.[4]) || 32);
      const x = Number(tile[1]), y = Number(tile[2]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const ex = tile[3] === undefined || tile[3] === null ? x + tw : Number(tile[3]) + tw;
      const ey = tile[4] === undefined || tile[4] === null ? y + th : Number(tile[4]) + th;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (ex > maxX) maxX = ex;
      if (ey > maxY) maxY = ey;
    });
    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) return null;
    return { minX, minY, maxX, maxY, tiles, placements, defaultTile: geom.default, xLines: geom.x_lines || [], yLines: geom.y_lines || [] };
  }
  function renderMerchantRoute(content, panel) {
    const currentEntry = entry(MERCHANT_SETTINGS_KEY) || entrySuffix(".MerchantConfigUI.settings");
    let wrapper = isObject(currentEntry?.value) ? clone(currentEntry.value) : { version: 1 };
    let settings = merchantSettingsValue(currentEntry);
    settings.mluck = isObject(settings.mluck) ? settings.mluck : {};
    settings.mluck.patrol = isObject(settings.mluck.patrol) ? settings.mluck.patrol : {};
    const patrol = settings.mluck.patrol;
    let route = Array.isArray(patrol.waypoints) ? clone(patrol.waypoints) : [];
    let returnToTown = patrol.returnToTown !== false;
    const presetKey = MERCHANT_NAME + ".MerchantConfigUI.patrolPresets";
    const presetEntry = entry(presetKey) || entrySuffix(".MerchantConfigUI.patrolPresets");
    const presets = isObject(presetEntry?.value?.presets) ? clone(presetEntry.value.presets) : {};
    const section = make("div", { class: "m3-body" });
    const help = make("div", { class: "m3-help", text: "Select a route action to edit it. Town actions cast Town and return to the map town before continuing." });
    const townLabel = make("label", { class: "m3-check" });
    const townCheck = make("input", { type: "checkbox" }); townCheck.checked = returnToTown;
    townLabel.append(townCheck, make("span", { text: "Cast Town automatically after the final route action" }));
    const everyInput = make("input", { type: "number", min: "1", max: "1440", step: "1", value: patrol.everyMinutes || 45, "aria-label": "Minutes between patrols" });
    const everyLabel = make("label", { class: "m3-field" }, make("span", { text: "Minutes between patrols" }), everyInput);
    const select = make("select", { class: "m3-area", size: "8", "aria-label": "Route actions" });
    const detail = make("div", { class: "m3-section" });
    let selected = route.length ? 0 : -1;
    const status = make("div", { class: "m3-help" });
    let previewOpen = false;
    let previewMap = "";
    let previewZoom = 1;
    let previewPanX = 0;
    let previewPanY = 0;
    let previewDrag = null;
    const patrolMapCache = new Map();
    const patrolTilesetCache = new Map();
    let previewBgCanvas = null;
    let previewBgKey = "";
    const preview = make("div", { id: "merchant_patrol_route_preview_float" });
    Object.assign(preview.style, {
      display: "none",
      position: "fixed",
      left: "max(16px, calc(50vw - 440px))",
      top: "40px",
      width: "min(880px, calc(100vw - 32px))",
      maxHeight: "calc(100vh - 64px)",
      zIndex: "2147483647",
      background: "rgba(5, 7, 10, 0.98)",
      border: "2px solid var(--gx-lime)",
      borderRadius: "8px",
      boxShadow: "0 18px 48px rgba(0, 0, 0, 0.7), 0 0 24px color-mix(in srgb,var(--gx-lime) 25%,transparent)",
      fontFamily: "var(--gx-font)",
      color: "var(--gx-text)",
      overflow: "hidden",
      resize: "both",
    });
    const previewHead = make("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", height: "34px", padding: "0 10px", background: "linear-gradient(135deg,var(--gx-card),var(--gx-bg))", borderBottom: "1px solid var(--gx-edge)", cursor: "move", userSelect: "none" } });
    const previewTitleEl = make("span", { text: "Patrol Route Preview", style: { fontSize: "14px", fontWeight: "700", color: "var(--gx-lime)" } });
    const previewCloseBtn = themedButton("CLOSE", () => { previewOpen = false; preview.style.display = "none"; viewRoute.textContent = "VIEW ROUTE"; }, "danger");
    Object.assign(previewCloseBtn.style, { padding: "2px 9px", fontSize: "10px" });
    previewHead.append(previewTitleEl, previewCloseBtn);
    const previewToolbar = make("div", { class: "m3-actions", style: { padding: "6px 10px", margin: "0", background: "var(--gx-bg)", borderBottom: "1px solid var(--gx-edge)", alignItems: "center" } });
    const previewMapSelect = make("select", { "aria-label": "Preview map" });
    const previewCanvasWrap = make("div", { style: { padding: "8px 10px", overflow: "auto", background: "var(--gx-bg)" } });
    const previewCanvas = make("canvas", { width: "840", height: "540", "aria-label": "Patrol route map preview" });
    previewCanvas.style.cssText = "display:block;width:100%;height:auto;min-height:240px;background:var(--gx-bg);border:1px solid var(--gx-edge);touch-action:none;cursor:grab";
    previewCanvasWrap.append(previewCanvas);
    const previewStatus = make("div", { class: "m3-help", style: { margin: "0", padding: "5px 10px", background: "var(--gx-bg)", borderTop: "1px solid var(--gx-edge)", color: "var(--gx-lime)" } });
    const previewLegend = make("div", { class: "m3-help", text: "■ TOWN   ● WAYPOINT   ◆ MAP ENTRY   - - RETURN TO TOWN   Drag markers to move · Drag map to pan · Scroll or +/- to zoom", style: { margin: "0", padding: "4px 10px 7px", background: "var(--gx-bg)" } });
    let winDrag = null;
    previewHead.addEventListener("pointerdown", (event) => {
      if (event.target.closest("button")) return;
      const rect = preview.getBoundingClientRect();
      winDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
      try { previewHead.setPointerCapture(event.pointerId); } catch (_) {}
      event.preventDefault();
    });
    previewHead.addEventListener("pointermove", (event) => {
      if (!winDrag || winDrag.pointerId !== event.pointerId) return;
      const nextLeft = Math.max(4, Math.min(window.innerWidth - 120, winDrag.left + event.clientX - winDrag.startX));
      const nextTop = Math.max(4, Math.min(window.innerHeight - 60, winDrag.top + event.clientY - winDrag.startY));
      preview.style.left = nextLeft + "px";
      preview.style.top = nextTop + "px";
    });
    const endWinDrag = (event) => { if (winDrag && winDrag.pointerId === event.pointerId) { winDrag = null; try { previewHead.releasePointerCapture(event.pointerId); } catch (_) {} } };
    previewHead.addEventListener("pointerup", endWinDrag);
    previewHead.addEventListener("pointercancel", endWinDrag);
    const loadMapDetails = (mapName) => {
      const key = String(mapName || "main").trim() || "main";
      if (patrolMapCache.has(key)) return patrolMapCache.get(key);
      const entryObj = { status: "loading", data: null };
      patrolMapCache.set(key, entryObj);
      fetch("/pi-game-data/maps/" + encodeURIComponent(key), { cache: "no-store", credentials: "same-origin" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Map data HTTP " + res.status))))
        .then((data) => {
          entryObj.status = "ready";
          entryObj.data = data;
          previewBgKey = "";
          if (previewOpen) drawPreview();
        })
        .catch(() => {
          entryObj.status = "error";
          if (previewOpen) drawPreview();
        });
      return entryObj;
    };
    const loadTilesetImage = (file) => {
      if (!file) return null;
      const normalized = String(file).startsWith("/") ? String(file) : "/" + String(file);
      const url = SPRITE_ORIGIN + normalized;
      if (patrolTilesetCache.has(url)) return patrolTilesetCache.get(url);
      const rec = { img: new Image(), ready: false, failed: false };
      rec.img.onload = () => {
        rec.ready = true;
        previewBgKey = "";
        if (previewOpen) drawPreview();
      };
      rec.img.onerror = () => { rec.failed = true; };
      rec.img.src = url;
      patrolTilesetCache.set(url, rec);
      return rec;
    };
    const mapSpawn = (mapName) => {
      const cached = patrolMapCache.get(mapName);
      const spawn = cached?.data?.spawns?.[0];
      const x = Number(spawn?.[0]), y = Number(spawn?.[1]);
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : { x: 0, y: 0 };
    };
    const presetSelect = make("select", { "aria-label": "Map preset" });
    presetSelect.append(make("option", { value: "main", text: "main" }));
    Object.keys(presets).filter((name) => name !== "main").sort().forEach((name) => presetSelect.append(make("option", { value: name, text: name })));
    const captureDetail = () => {
      const point = route[selected]; if (!point) return;
      const label = detail.querySelector("[data-route-label]"); if (label) point.label = label.value;
      const town = String(point.action || point.type || point.to || "").toLowerCase() === "town" || point.town === true;
      if (!town) {
        const map = detail.querySelector("[data-route-map]"), x = detail.querySelector("[data-route-x]"), y = detail.querySelector("[data-route-y]");
        if (map) point.map = map.value.trim(); if (x && x.value !== "") point.x = Number(x.value); if (y && y.value !== "") point.y = Number(y.value);
      }
    };
    const previewGroups = () => {
      const groups = {};
      const ensure = (map) => groups[map] || (groups[map] = { points: [], segments: [] });
      const append = (group, point) => {
        const last = group.points[group.points.length - 1];
        if (last && last.x === point.x && last.y === point.y && (last.kind === "town" || last.kind === "start") && point.kind === "town") return last;
        group.points.push(point); return point;
      };
      const segment = (group, from, to, returning) => {
        if (from && to && (from.x !== to.x || from.y !== to.y)) group.segments.push({ from, to, returning: !!returning });
      };
      const startMap = String(patrol.map || "main");
      let map = startMap;
      const startSpawn = mapSpawn(map);
      let current = append(ensure(map), { x: startSpawn.x, y: startSpawn.y, kind: "start", label: "Town start" });
      route.forEach((point, index) => {
        const isTown = String(point?.action || point?.type || point?.to || "").toLowerCase() === "town" || point?.town === true;
        if (isTown) {
          const sp = mapSpawn(map);
          const town = { x: sp.x, y: sp.y, kind: "town", label: point.label || "Town" };
          const group = ensure(map); segment(group, current, town, false); current = append(group, town); return;
        }
        const nextMap = String(point.map || startMap).trim() || startMap;
        if (nextMap !== map) {
          map = nextMap;
          const sp = mapSpawn(map);
          current = append(ensure(map), { x: sp.x, y: sp.y, kind: "entry", label: "Map entry" });
        }
        const waypoint = { x: Number(point.x) || 0, y: Number(point.y) || 0, kind: "waypoint", label: point.label || ("Waypoint " + (index + 1)), number: index + 1, sourceIndex: index };
        const group = ensure(map); segment(group, current, waypoint, false); current = append(group, waypoint);
      });
      const last = current && current.kind;
      if (townCheck.checked && current && last !== "town" && last !== "start") {
        const sp = mapSpawn(map);
        const town = { x: sp.x, y: sp.y, kind: "return", label: "Return to town" };
        const group = ensure(map); segment(group, current, town, true); append(group, town);
      }
      return groups;
    };
    const updatePreviewMaps = (groups) => {
      const maps = Object.keys(groups);
      if (!maps.length) maps.push(String(patrol.map || "main"));
      maps.sort((a, b) => a === "main" ? -1 : b === "main" ? 1 : a.localeCompare(b));
      if (!maps.includes(previewMap)) previewMap = maps[0];
      previewMapSelect.replaceChildren(...maps.map((map) => make("option", { value: map, text: map })));
      previewMapSelect.value = previewMap;
      return groups[previewMap] || { points: [], segments: [] };
    };
    const drawPreview = () => {
      const canvas = previewCanvas, ctx = canvas.getContext("2d");
      if (!ctx) return;
      const group = updatePreviewMaps(previewGroups());
      const mapState = loadMapDetails(previewMap);
      const mapData = mapState?.data;
      const info = mapGeometryBounds(mapData?.geometry);
      const points = group.points;
      let minX = 0, minY = 0, maxX = 0, maxY = 0;
      if (info) {
        minX = info.minX; minY = info.minY; maxX = info.maxX; maxY = info.maxY;
      } else {
        points.forEach((point) => { minX = Math.min(minX, point.x); minY = Math.min(minY, point.y); maxX = Math.max(maxX, point.x); maxY = Math.max(maxY, point.y); });
      }
      if (previewDrag?.mode === "waypoint" && previewDrag.map === previewMap) { minX = previewDrag.minX; minY = previewDrag.minY; maxX = previewDrag.maxX; maxY = previewDrag.maxY; }
      const width = Math.max(200, maxX - minX), height = Math.max(200, maxY - minY), padding = info ? 12 : 40;
      const scale = Math.min((canvas.width - padding * 2) / width, (canvas.height - padding * 2) / height) * previewZoom;
      const centerX = canvas.width / 2 + previewPanX, centerY = canvas.height / 2 + previewPanY;
      const mapCenterX = (minX + maxX) / 2, mapCenterY = (minY + maxY) / 2;
      const project = (point) => ({ x: centerX + (point.x - mapCenterX) * scale, y: centerY + (point.y - mapCenterY) * scale });
      const gridLeft = project({ x: minX, y: minY }).x, gridTop = project({ x: minX, y: minY }).y;
      const gridRight = project({ x: maxX, y: maxY }).x, gridBottom = project({ x: maxX, y: maxY }).y;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (info) {
        const tilesets = mapData?.tilesets || {};
        let readyTiles = 0, totalTiles = 0;
        const usedSet = new Set();
        info.tiles.forEach((def) => {
          const tsKey = def?.[0];
          if (tsKey && !usedSet.has(tsKey) && tilesets[tsKey]?.file) {
            usedSet.add(tsKey);
            totalTiles++;
            if (loadTilesetImage(tilesets[tsKey].file)?.ready) readyTiles++;
          }
        });
        const bgKey = previewMap + "|" + canvas.width + "x" + canvas.height + "|" + gridLeft.toFixed(1) + "," + gridTop.toFixed(1) + "," + gridRight.toFixed(1) + "," + gridBottom.toFixed(1) + "|" + readyTiles + "/" + totalTiles;
        if (!previewBgCanvas || previewBgKey !== bgKey) {
          if (!previewBgCanvas) previewBgCanvas = document.createElement("canvas");
          previewBgCanvas.width = canvas.width;
          previewBgCanvas.height = canvas.height;
          const bctx = previewBgCanvas.getContext("2d");
          bctx.clearRect(0, 0, canvas.width, canvas.height);
          bctx.fillStyle = "#10191e";
          bctx.fillRect(0, 0, canvas.width, canvas.height);
          bctx.imageSmoothingEnabled = false;
          bctx.fillStyle = "#2b4539";
          bctx.fillRect(gridLeft, gridTop, gridRight - gridLeft, gridBottom - gridTop);
          info.placements.forEach((tile) => {
            const def = info.tiles[tile[0]];
            if (!def) return;
            const tw = Math.max(1, Number(def[3]) || 32);
            const th = Math.max(1, Number(def[4]) || 32);
            const sx = Number(tile[1]), sy = Number(tile[2]);
            if (!Number.isFinite(sx) || !Number.isFinite(sy)) return;
            const ex = tile[3] === undefined || tile[3] === null ? sx : Number(tile[3]);
            const ey = tile[4] === undefined || tile[4] === null ? sy : Number(tile[4]);
            const ts = tilesets[def[0]];
            const tsRec = ts?.file ? loadTilesetImage(ts.file) : null;
            const srcX = Number(def[1]) || 0, srcY = Number(def[2]) || 0;
            for (let dx = sx; dx <= ex; dx += tw) {
              for (let dy = sy; dy <= ey; dy += th) {
                const dw = Math.min(tw, ex - dx + tw);
                const dh = Math.min(th, ey - dy + th);
                const p0 = project({ x: dx, y: dy });
                const p1 = project({ x: dx + dw, y: dy + dh });
                if (p1.x < 0 || p1.y < 0 || p0.x > canvas.width || p0.y > canvas.height) continue;
                if (tsRec?.ready) {
                  try {
                    bctx.drawImage(tsRec.img, srcX, srcY, dw, dh, p0.x, p0.y, Math.max(1, p1.x - p0.x), Math.max(1, p1.y - p0.y));
                    continue;
                  } catch (_) {}
                }
                bctx.fillStyle = tile[0] === info.defaultTile ? "#3e5e49" : "#66735b";
                bctx.fillRect(p0.x, p0.y, Math.max(1, p1.x - p0.x), Math.max(1, p1.y - p0.y));
              }
            }
          });
          (mapData?.doors || []).forEach((door) => {
            const p = project({ x: Number(door[0]) || 0, y: Number(door[1]) || 0 });
            if (p.x < -8 || p.y < -8 || p.x > canvas.width + 8 || p.y > canvas.height + 8) return;
            bctx.fillStyle = "rgba(185, 145, 255, 0.9)";
            bctx.strokeStyle = "#16102b";
            bctx.lineWidth = 1.5;
            bctx.beginPath(); bctx.arc(p.x, p.y, 4, 0, Math.PI * 2); bctx.fill(); bctx.stroke();
          });
          bctx.strokeStyle = "rgba(0,0,0,0.6)";
          bctx.lineWidth = 1;
          bctx.strokeRect(gridLeft + 0.5, gridTop + 0.5, gridRight - gridLeft - 1, gridBottom - gridTop - 1);
          previewBgKey = bgKey;
        }
        ctx.drawImage(previewBgCanvas, 0, 0);
      } else {
        ctx.fillStyle = "#10191e"; ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#253c36"; ctx.fillRect(gridLeft, gridTop, gridRight - gridLeft, gridBottom - gridTop);
        ctx.save(); ctx.strokeStyle = "rgba(190,220,195,.16)"; ctx.lineWidth = 1;
        for (let i = 1; i < 8; i++) { const x = gridLeft + (gridRight - gridLeft) * i / 8, y = gridTop + (gridBottom - gridTop) * i / 8; ctx.beginPath(); ctx.moveTo(x, gridTop); ctx.lineTo(x, gridBottom); ctx.stroke(); ctx.beginPath(); ctx.moveTo(gridLeft, y); ctx.lineTo(gridRight, y); ctx.stroke(); }
        ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.strokeRect(gridLeft, gridTop, gridRight - gridLeft, gridBottom - gridTop); ctx.restore();
      }
      group.segments.forEach((path) => { const a = project(path.from), b = project(path.to); ctx.save(); ctx.lineCap = "round"; ctx.lineWidth = 8; ctx.strokeStyle = "rgba(8,12,18,.72)"; if (path.returning) ctx.setLineDash([10, 7]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = path.returning ? "#f2b84b" : "#51d2e1"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore(); });
      points.forEach((point) => { const p = project(point); ctx.save();
        if (["start", "town", "return"].includes(point.kind)) { ctx.fillStyle = point.kind === "return" ? "#f2b84b" : "#ffe093"; ctx.strokeStyle = "#3b2410"; ctx.lineWidth = 2; ctx.fillRect(p.x - 6, p.y - 6, 12, 12); ctx.strokeRect(p.x - 6, p.y - 6, 12, 12); ctx.fillStyle = "#3b2410"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("T", p.x, p.y + 0.5); }
        else if (point.kind === "entry") { ctx.fillStyle = "#b991ff"; ctx.strokeStyle = "#22183d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y - 7); ctx.lineTo(p.x + 7, p.y); ctx.lineTo(p.x, p.y + 7); ctx.lineTo(p.x - 7, p.y); ctx.closePath(); ctx.fill(); ctx.stroke(); }
        else { ctx.fillStyle = "#51d2e1"; ctx.strokeStyle = "#0c3037"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.fillStyle = "#082126"; ctx.font = "bold 9px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(point.number), p.x, p.y); }
        ctx.font = "10px monospace"; ctx.textAlign = "left"; ctx.textBaseline = "bottom"; ctx.lineWidth = 4; ctx.strokeStyle = "rgba(8,12,18,.9)"; ctx.strokeText(point.label, p.x + 10, p.y - 5); ctx.fillStyle = "#f0f1fa"; ctx.fillText(point.label, p.x + 10, p.y - 5); ctx.restore();
      });
      const mapLabel = mapData?.name && mapData.name !== previewMap ? mapData.name + " (" + previewMap + ")" : previewMap;
      previewTitleEl.textContent = "Patrol Route Preview — " + mapLabel;
      const statusTail = info ? "Game map loaded · Drag markers to edit" : mapState?.status === "loading" ? "Loading game map..." : "Coordinate preview (map texture unavailable)";
      previewStatus.textContent = points.filter((point) => point.kind === "waypoint").length + " waypoint(s) on " + previewMap + " · " + statusTail;
      return { project, group, scale, minX, minY, maxX, maxY };
    };
    const previewPoint = (event) => { const rect = previewCanvas.getBoundingClientRect(); return { x: (event.clientX - rect.left) * previewCanvas.width / Math.max(1, rect.width), y: (event.clientY - rect.top) * previewCanvas.height / Math.max(1, rect.height) }; };
    const renderDetail = () => {
      detail.replaceChildren(); const point = route[selected];
      if (!point) { detail.append(make("div", { class: "m3-help", text: "Select an action or add a new waypoint to edit its details." })); if (previewOpen) drawPreview(); return; }
      const town = String(point.action || point.type || point.to || "").toLowerCase() === "town" || point.town === true;
      detail.append(make("div", { class: "m3-title", text: town ? "SELECTED ACTION: TOWN SKILL" : "SELECTED ACTION: WAYPOINT" }));
      detail.append(make("label", { class: "m3-field" }, make("span", { text: "Label" }), make("input", { type: "text", value: point.label || (town ? "Town" : "Waypoint"), "data-route-label": "" })));
      if (town) detail.append(make("div", { class: "m3-help", text: "Casts Town at this point in the route, then continues after returning to the map town." }));
      else { const grid = make("div", { class: "m3-grid" }); grid.append(
        make("label", { class: "m3-field" }, make("span", { text: "Map" }), make("input", { type: "text", value: point.map || "main", "data-route-map": "" })),
        make("label", { class: "m3-field" }, make("span", { text: "X" }), make("input", { type: "number", step: "1", value: point.x ?? 0, "data-route-x": "" })),
        make("label", { class: "m3-field" }, make("span", { text: "Y" }), make("input", { type: "number", step: "1", value: point.y ?? 0, "data-route-y": "" }))); detail.append(grid); }
      if (previewOpen) drawPreview();
    };
    const renderList = () => {
      select.replaceChildren(); route.forEach((point, index) => {
        const town = String(point?.action || point?.type || point?.to || "").toLowerCase() === "town" || point?.town === true;
        const label = town ? "TOWN — " + (point.label || "Town") : "WAYPOINT — " + (point.label || ("Waypoint " + (index + 1))) + " (" + point.x + ", " + point.y + ")";
        select.append(make("option", { value: String(index), text: (index + 1) + ". " + label, selected: index === selected }));
      }); if (!route.length) select.append(make("option", { disabled: true, text: "No route actions configured" })); if (previewOpen) drawPreview();
    };
    const control = (label, handler, className = "") => { const button = themedButton(label, handler); if (className) button.className += " " + className; return button; };
    const insert = (point, before) => { captureDetail(); const index = selected >= 0 ? selected + (before ? 0 : 1) : route.length; route.splice(index, 0, point); selected = index; renderList(); renderDetail(); };
    const addWaypoint = () => insert({ map: "main", x: 0, y: 0, label: "New waypoint" }, false);
    const addTownBefore = () => insert({ action: "town", label: "Town" }, true);
    const addTownAfter = () => insert({ action: "town", label: "Town" }, false);
    const move = (delta) => { captureDetail(); const next = selected + delta; if (selected < 0 || next < 0 || next >= route.length) return; const moved = route.splice(selected, 1)[0]; route.splice(next, 0, moved); selected = next; renderList(); renderDetail(); };
    const remove = () => { captureDetail(); if (selected < 0 || selected >= route.length) return; route.splice(selected, 1); selected = Math.min(selected, route.length - 1); renderList(); renderDetail(); };
    select.addEventListener("change", () => { captureDetail(); selected = Number(select.value); renderDetail(); });
    detail.addEventListener("input", () => { captureDetail(); renderList(); if (previewOpen) drawPreview(); });
    const actions = make("div", { class: "m3-actions" });
    const openPreviewModal = () => {
      document.getElementById("merchant_patrol_route_preview_float")?.remove();
      document.body.appendChild(preview);
      previewOpen = true;
      preview.style.display = "block";
      viewRoute.textContent = "HIDE ROUTE";
      drawPreview();
    };
    const closePreviewModal = () => {
      previewOpen = false;
      preview.style.display = "none";
      preview.remove();
      viewRoute.textContent = "VIEW ROUTE";
    };
    const viewRoute = control("VIEW ROUTE", () => {
      captureDetail();
      if (previewOpen) closePreviewModal();
      else openPreviewModal();
    });
    const zoomOut = control("−", () => { previewZoom = Math.max(0.15, previewZoom / 1.25); drawPreview(); });
    const zoomIn = control("+", () => { previewZoom = Math.min(12, previewZoom * 1.25); drawPreview(); });
    const fitRoute = control("FIT ROUTE", () => { previewZoom = 1; previewPanX = 0; previewPanY = 0; drawPreview(); });
    previewToolbar.append(make("span", { class: "m3-help", text: "MAP", style: { margin: "0" } }), previewMapSelect, zoomOut, zoomIn, fitRoute);
    preview.append(previewHead, previewToolbar, previewCanvasWrap, previewStatus, previewLegend);
    previewMapSelect.addEventListener("change", () => { previewMap = previewMapSelect.value; previewZoom = 1; previewPanX = 0; previewPanY = 0; drawPreview(); });
    townCheck.addEventListener("change", () => { if (previewOpen) drawPreview(); });
    previewCanvas.addEventListener("wheel", (event) => { event.preventDefault(); previewZoom = Math.max(0.15, Math.min(12, previewZoom * (event.deltaY < 0 ? 1.2 : 1 / 1.2))); drawPreview(); }, { passive: false });
    previewCanvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 && event.pointerType !== "touch") return;
      captureDetail(); const screen = previewPoint(event), view = drawPreview();
      let closest = null, distance = Infinity;
      view.group.points.forEach((point) => { if (point.kind !== "waypoint") return; const marker = view.project(point), delta = Math.hypot(marker.x - screen.x, marker.y - screen.y); if (delta < distance) { closest = point; distance = delta; } });
      if (closest && distance <= 18) {
        selected = closest.sourceIndex; renderList(); renderDetail();
        previewDrag = { mode: "waypoint", pointerId: event.pointerId, sourceIndex: closest.sourceIndex, start: screen, x: closest.x, y: closest.y, scale: view.scale, map: previewMap, minX: view.minX, minY: view.minY, maxX: view.maxX, maxY: view.maxY };
      } else previewDrag = { mode: "pan", pointerId: event.pointerId, start: screen, panX: previewPanX, panY: previewPanY };
      previewCanvas.style.cursor = "grabbing"; try { previewCanvas.setPointerCapture(event.pointerId); } catch (_) {} event.preventDefault();
    });
    previewCanvas.addEventListener("pointermove", (event) => {
      if (!previewDrag) return;
      if (previewDrag.pointerId !== event.pointerId) return;
      const screen = previewPoint(event);
      if (previewDrag.mode === "waypoint") {
        const point = route[previewDrag.sourceIndex]; if (!point) return;
        point.x = Math.round(previewDrag.x + (screen.x - previewDrag.start.x) / previewDrag.scale);
        point.y = Math.round(previewDrag.y + (screen.y - previewDrag.start.y) / previewDrag.scale);
        if (selected === previewDrag.sourceIndex) { const x = detail.querySelector("[data-route-x]"), y = detail.querySelector("[data-route-y]"); if (x) x.value = point.x; if (y) y.value = point.y; }
        renderList(); drawPreview();
      } else { previewPanX = previewDrag.panX + screen.x - previewDrag.start.x; previewPanY = previewDrag.panY + screen.y - previewDrag.start.y; drawPreview(); }
    });
    const finishPreviewDrag = (event) => { if (!previewDrag || previewDrag.pointerId !== event.pointerId) return; previewDrag = null; previewCanvas.style.cursor = "grab"; try { previewCanvas.releasePointerCapture(event.pointerId); } catch (_) {} };
    previewCanvas.addEventListener("pointerup", finishPreviewDrag); previewCanvas.addEventListener("pointercancel", finishPreviewDrag);
    actions.append(control("UP", () => move(-1)), control("DOWN", () => move(1)), control("ADD WAYPOINT", addWaypoint), control("TOWN BEFORE", addTownBefore), control("TOWN AFTER", addTownAfter), control("REMOVE", remove, "m3-secondary"), viewRoute);
    const save = control("APPLY AND SAVE", async () => {
      try {
        captureDetail(); const parsed = route;
        const everyMinutes = Number(everyInput.value);
        if (!(everyMinutes >= 1 && everyMinutes <= 1440)) throw new Error("Minutes between patrols must be from 1 to 1440.");
        if (!Array.isArray(parsed) || parsed.some((point) => !isObject(point) || (String(point.action || point.type || point.to || "").toLowerCase() !== "town" && point.town !== true && (!String(point.map || "").trim() || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y)))))) throw new Error("Every waypoint needs a map and numeric X/Y coordinates.");
        settings.mluck.patrol.waypoints = parsed.map((point) => String(point.action || point.type || point.to || "").toLowerCase() === "town" || point.town === true ? { action: "town", label: String(point.label || "Town") } : { map: String(point.map), x: Number(point.x), y: Number(point.y), label: String(point.label || "Waypoint") });
        settings.mluck.patrol.returnToTown = townCheck.checked;
        settings.mluck.patrol.everyMinutes = everyMinutes;
        const next = Object.assign({}, wrapper, { version: wrapper.version || 1, updatedAt: Date.now(), settings });
        statusNode(panel, "Saving patrol route...");
        await writeEntries({ [MERCHANT_SETTINGS_KEY]: next });
        const ack = await sendMerchantSettingsApply(panel, "configuration");
        wrapper = next; returnToTown = townCheck.checked;
        statusNode(panel, ack?.ok ? "Patrol route saved and applied to the Merchant runtime." : "Patrol route saved. Reload the Merchant to apply it.");
      } catch (error) { statusNode(panel, error.message || "Unable to save the patrol route.", true); }
    }, "primary");
    const savePreset = control("SAVE PRESET", async () => {
      try { captureDetail(); presets[presetSelect.value] = { waypoints: clone(route), returnToTown: townCheck.checked, savedAt: Date.now() }; await writeEntries({ [presetKey]: { version: 1, updatedAt: Date.now(), presets } }); status.textContent = "Saved current route as the " + presetSelect.value + " preset."; }
      catch (error) { status.textContent = error.message || "Unable to save map preset."; }
    });
    const loadPreset = control("LOAD PRESET", () => { const preset = presets[presetSelect.value]; route = Array.isArray(preset?.waypoints) ? clone(preset.waypoints) : []; selected = route.length ? 0 : -1; townCheck.checked = preset ? preset.returnToTown !== false : true; renderList(); renderDetail(); status.textContent = preset ? "Loaded preset. Apply and Save to keep it." : "No saved preset for this map; loaded a blank route."; });
    section.append(help, everyLabel, townLabel, make("div", { class: "m3-title", text: "ROUTE ACTIONS" }), select, actions, detail,
      make("div", { class: "m3-actions" }, presetSelect, loadPreset, savePreset), status,
      make("div", { class: "m3-actions" }, save, control("CLOSE", () => { closePreviewModal(); panel.remove(); stopRefresh(panel); })));
    renderList(); renderDetail(); content.append(section);
  }
  function trioStatsRecord(name) {
    const direct = entry(name + ".Trio.metricsData")?.value;
    if (isObject(direct) && Number(direct.updatedAt)) return direct;
    const published = publisherEntry(name, "Metrics.v2", [name + ".Trio.metricsData"]);
    return isObject(published?.value) ? published.value : null;
  }
  function trioStatsPoint(point) {
    if (Array.isArray(point)) return [Number(point[0]) || 0, Number(point[1]) || 0];
    if (!isObject(point)) return null;
    const at = Number(point.at ?? point.timestamp ?? point.time);
    const value = Number(point.value ?? point.total ?? point.y);
    return Number.isFinite(at) && Number.isFinite(value) ? [at, value] : null;
  }
  function trioStatsRateSeries(members, key) {
    const lists = members.map((member) => {
      const points = member.data?.history?.[key];
      return Array.isArray(points) ? points.map(trioStatsPoint).filter(Boolean).sort((a, b) => a[0] - b[0]) : [];
    }).filter((points) => points.length);
    if (!lists.length) return [];
    const start = Math.min(...lists.map((list) => list[0][0]));
    const end = Math.max(...lists.map((list) => list[list.length - 1][0]));
    const cumulative = [];
    for (let at = Math.ceil(start / 60000) * 60000; at <= end; at += 60000) {
      let total = 0;
      lists.forEach((list) => { let value = 0; for (const point of list) { if (point[0] > at) break; value = point[1]; } total += value; });
      cumulative.push([at, total]);
    }
    const rates = [];
    let first = 0;
    for (let index = 1; index < cumulative.length; index += 1) {
      while (first < index - 1 && cumulative[index][0] - cumulative[first + 1][0] >= 5 * 60000) first += 1;
      const span = cumulative[index][0] - cumulative[first][0];
      if (span > 0) rates.push([cumulative[index][0], Math.max(0, (cumulative[index][1] - cumulative[first][1]) / span * 3600000)]);
    }
    return rates;
  }
  function trioStatsSparkline(points, color) {
    if (!points || points.length < 2) return make("div", { class: "pi-stats-no-series", text: "collecting samples..." });
    const width = 270, height = 46, max = Math.max(1, ...points.map((point) => point[1]));
    const firstAt = points[0][0], span = Math.max(1, points[points.length - 1][0] - firstAt);
    const coordinates = points.map((point) => [2 + (point[0] - firstAt) / span * (width - 4), height - 3 - point[1] / max * (height - 8)]);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", String(width)); svg.setAttribute("height", String(height)); svg.setAttribute("viewBox", `0 0 ${width} ${height}`); svg.setAttribute("class", "pi-stats-sparkline");
    const polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    polygon.setAttribute("points", `2,${height - 3} ${coordinates.map((point) => point.map((value) => value.toFixed(1)).join(",")).join(" ")} ${width - 2},${height - 3}`); polygon.setAttribute("fill", color); polygon.setAttribute("fill-opacity", "0.16");
    const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    line.setAttribute("points", coordinates.map((point) => point.map((value) => value.toFixed(1)).join(",")).join(" ")); line.setAttribute("fill", "none"); line.setAttribute("stroke", color); line.setAttribute("stroke-width", "1.6");
    svg.append(polygon, line); return svg;
  }
  function trioStatsLargeChart(points, color, title, unit) {
    const card = make("section", { class: "pi-trio-graph-card" });
    const current = points?.length ? points[points.length - 1][1] : 0;
    card.append(make("div", { class: "pi-trio-graph-title", text: title }),
      make("div", {}, make("span", { class: "pi-trio-graph-value", text: formatNumber(current) }), make("span", { class: "pi-trio-graph-unit", text: unit })));
    if (!points || points.length < 2) {
      card.append(make("div", { class: "pi-trio-graph-empty", text: "Collecting shared Trio history. More samples are needed to draw this graph." }));
      return card;
    }
    const width = 900, height = 290, left = 68, right = 886, top = 16, bottom = 246;
    const max = Math.max(1, ...points.map((point) => point[1]));
    const firstAt = points[0][0], lastAt = points[points.length - 1][0], span = Math.max(1, lastAt - firstAt);
    const coords = points.map((point) => [left + (point[0] - firstAt) / span * (right - left), bottom - point[1] / max * (bottom - top)]);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`); svg.setAttribute("class", "pi-trio-graph-svg"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", title + " over time");
    const svgNode = (name, attrs, textValue) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", name);
      Object.entries(attrs || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
      if (textValue !== undefined) node.textContent = textValue;
      return node;
    };
    for (let index = 0; index <= 4; index += 1) {
      const y = top + (bottom - top) * index / 4;
      const value = max * (4 - index) / 4;
      svg.append(svgNode("line", { x1: left, y1: y, x2: right, y2: y, stroke: "var(--gx-edge)", "stroke-width": 1 }));
      svg.append(svgNode("text", { x: left - 9, y: y + 4, fill: "#9aa8b3", "font-size": 11, "font-family": "Arial, sans-serif", "text-anchor": "end" }, formatNumber(value)));
    }
    const coordinateList = coords.map((point) => point.map((value) => value.toFixed(1)).join(",")).join(" ");
    svg.append(svgNode("polygon", { points: `${left},${bottom} ${coordinateList} ${right},${bottom}`, fill: color, "fill-opacity": .13 }));
    svg.append(svgNode("polyline", { points: coordinateList, fill: "none", stroke: color, "stroke-width": 2.5, "stroke-linejoin": "round", "stroke-linecap": "round" }));
    const last = coords[coords.length - 1];
    svg.append(svgNode("circle", { cx: last[0], cy: last[1], r: 4, fill: color, stroke: "var(--gx-edge)", "stroke-width": 2 }));
    const timeLabel = (at) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    svg.append(svgNode("text", { x: left, y: 274, fill: "#9aa8b3", "font-size": 11, "font-family": "Arial, sans-serif", "text-anchor": "start" }, timeLabel(firstAt)));
    svg.append(svgNode("text", { x: right, y: 274, fill: "#9aa8b3", "font-size": 11, "font-family": "Arial, sans-serif", "text-anchor": "end" }, timeLabel(lastAt)));
    card.append(svg);
    return card;
  }
  function renderTrioGraphs(content) {
    const members = activeTrioTeam().map((member) => ({ name: member.name, color: member.color, data: trioStatsRecord(member.name) }));
    const live = members.filter((member) => member.data);
    const latestUpdate = live.reduce((latest, member) => Math.max(latest, timestamp(member.data.updatedAt)), 0);
    const fresh = live.some((member) => Date.now() - timestamp(member.data.updatedAt) <= 90000);
    const body = make("div", { class: "pi-body pi-trio-stats-body" });
    if (!live.length) {
      body.append(make("div", { class: "pi-stats-warning", text: "No Trio metric history is available in shared CaracAL+ storage yet." }));
      content.append(body);
      return;
    }
    body.append(make("div", { class: "pi-stats-freshness" },
      make("span", { text: "Gold and XP history · 5-minute rolling rate · shared CaracAL+ storage" }),
      make("span", { style: { color: fresh ? "#66dd66" : "#e13758" }, text: fresh ? "updated " + merchantDuration(Date.now() - latestUpdate) + " ago" : "STALE — last update " + merchantDuration(Date.now() - latestUpdate) + " ago" })));
    const totals = live.reduce((sum, member) => {
      sum.gold += Number(member.data.lootGold ?? member.data.goldEarned) || 0;
      sum.xp += Number(member.data.xpGained ?? member.data.xpEarned) || 0;
      return sum;
    }, { gold: 0, xp: 0 });
    const summary = make("div", { class: "pi-trio-graph-summary" });
    summary.append(trioStatsTile("Total gold looted", formatNumber(totals.gold), "current Trio session", "#8a7a2c"),
      trioStatsTile("Total XP earned", formatNumber(totals.xp), "current Trio session", "var(--gx-tint-edge)"),
      trioStatsTile("Characters reporting", live.length + " / " + members.length, "metrics in shared storage"));
    const graphs = make("div", { class: "pi-trio-graphs" });
    graphs.append(trioStatsLargeChart(trioStatsRateSeries(members, "gold"), "#e5c23c", "GOLD / HOUR", "gold per hour"),
      trioStatsLargeChart(trioStatsRateSeries(members, "xp"), "var(--gx-lime)", "XP / HOUR", "experience per hour"));
    body.append(summary, graphs);
    content.append(body);
  }
  function trioStatsTile(label, value, detail = "", accent = "var(--gx-edge)") {
    return make("div", { class: "pi-stats-tile", style: { borderColor: accent } },
      make("div", { class: "pi-label", style: { textTransform: "uppercase", fontSize: "9px" }, text: label }),
      make("div", { class: "pi-value", style: { color: "#fff", fontSize: "14px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, text: value }),
      detail ? make("div", { class: "pi-muted", style: { fontSize: "9px" }, text: detail }) : null);
  }
  function trioStatsTopList(map, limit, labelFor) {
    const rows = Object.keys(map || {}).sort((a, b) => Number(map[b]) - Number(map[a])).slice(0, limit);
    const total = Object.values(map || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
    const list = make("div", { class: "pi-stats-toplist" });
    if (!rows.length) return make("div", { class: "pi-stats-no-data", text: "Nothing recorded yet." });
    rows.forEach((key) => list.append(make("span", { class: "pi-stats-name", text: labelFor(key) }),
      make("span", { class: "pi-stats-number", text: formatNumber(map[key]) }),
      make("span", { class: "pi-stats-share", text: total ? (Number(map[key]) / total * 100).toFixed(0) + "%" : "0%" })));
    return list;
  }
  function renderTrioStats(content) {
    const members = activeTrioTeam().map((member) => ({ name: member.name, color: member.color, data: trioStatsRecord(member.name) }));
    const live = members.filter((member) => member.data);
    const freshMembers = live.filter((member) => Date.now() - timestamp(member.data.updatedAt) <= 90000);
    const latestUpdate = live.reduce((latest, member) => Math.max(latest, timestamp(member.data.updatedAt)), 0);
    const startedAt = live.reduce((earliest, member) => Math.min(earliest, timestamp(member.data.startedAt || member.data.sessionStartedAt || member.data.updatedAt)), Infinity);
    const referenceNow = freshMembers.length ? Date.now() : latestUpdate;
    const elapsedMs = live.length ? Math.max(1000, referenceNow - startedAt) : 0;
    const summary = { xp: 0, gold: 0, kills: 0, largestGoldDrop: 0, mobKills: {}, itemCounts: {}, damage: {} };
    live.forEach((member) => {
      const data = member.data;
      summary.xp += Number(data.xpGained ?? data.xpEarned) || 0;
      summary.gold += Number(data.lootGold ?? data.goldEarned) || 0;
      summary.kills = Math.max(summary.kills, Number(data.kills) || 0);
      summary.largestGoldDrop = Math.max(summary.largestGoldDrop, Number(data.largestGoldDrop) || 0);
      const kills = data.mobKills || data.killsByMonster || {};
      Object.keys(kills).forEach((type) => { summary.mobKills[type] = Math.max(summary.mobKills[type] || 0, Number(kills[type]) || 0); });
      const items = data.itemCounts || data.itemTotals || {};
      Object.keys(items).forEach((name) => { summary.itemCounts[name] = (summary.itemCounts[name] || 0) + (Number(items[name]) || 0); });
      if (isObject(data.damage)) Object.keys(data.damage).forEach((name) => {
        const record = data.damage[name] || {};
        const score = (Number(record.damage) || 0) + (Number(record.damageReturn) || 0) + (Number(record.reflect) || 0) + (Number(record.heal) || 0);
        if (!summary.damage[name] || score > summary.damage[name].score) summary.damage[name] = { score, entry: record, updatedAt: timestamp(data.updatedAt) };
      });
    });
    const warrior = members[0]?.data;
    const warriorState = characterStateFor(LEADER_NAME);
    const warriorElapsed = warrior ? Math.max(1000, referenceNow - timestamp(warrior.startedAt || warrior.sessionStartedAt || warrior.updatedAt)) : 0;
    const warriorXpRate = warriorElapsed ? (Number(warrior.xpGained ?? warrior.xpEarned) || 0) / warriorElapsed : 0;
    const currentXp = Number(warriorState.xp) || Number(warrior?.xp) || 0;
    const maxXp = Number(warriorState.max_xp) || Number(warrior?.maxXp) || 0;
    const timeToLevel = warriorXpRate > 0 && maxXp ? Math.max(0, maxXp - currentXp) / warriorXpRate : null;
    const itemTotal = Object.values(summary.itemCounts).reduce((sum, value) => sum + (Number(value) || 0), 0);
    const goldRate = elapsedMs ? summary.gold / elapsedMs * 3600000 : 0;
    const xpRate = elapsedMs ? summary.xp / elapsedMs * 3600000 : 0;
    const killRate = elapsedMs ? summary.kills / elapsedMs * 3600000 : 0;
    const body = make("div", { class: "pi-body pi-trio-stats-body" });
    if (!live.length) body.append(make("div", { class: "pi-stats-warning", text: "No Trio stats have been published yet. Each running Trio character publishes its stats to shared storage every few seconds." }));
    else body.append(make("div", { class: "pi-stats-freshness" },
      make("span", { text: "Live from shared storage · session " + merchantDuration(elapsedMs) }),
      make("span", { style: { color: freshMembers.length ? "#66dd66" : "#e13758" }, text: freshMembers.length ? "updated " + merchantDuration(Date.now() - latestUpdate) + " ago" : "STALE — last update " + merchantDuration(Date.now() - latestUpdate) + " ago" })));
    const memberGrid = make("div", { class: "pi-stats-member-grid" });
    members.forEach((member) => {
      const data = member.data;
      const isFresh = !!(data && Date.now() - timestamp(data.updatedAt) <= 90000);
      const memberElapsed = data ? Math.max(1000, (isFresh ? Date.now() : timestamp(data.updatedAt)) - timestamp(data.startedAt || data.sessionStartedAt || data.updatedAt)) : 0;
      const xp = Number(data?.xpGained ?? data?.xpEarned) || 0;
      const role = TEAM.find((item) => item.name === member.name)?.role || "";
      memberGrid.append(make("article", { class: "pi-stats-member" },
        make("div", { class: "pi-stats-member-name", style: { color: member.color }, text: member.name }),
        data ? make("div", { class: "pi-stats-member-status", style: { color: isFresh ? "#66dd66" : "#777" }, text: (isFresh ? "ONLINE" : "STALE") + " · " + role + " · LV " + (data.level || warriorState.level || "?") }) : make("div", { class: "pi-stats-member-status", text: "NO DATA" }),
        data ? make("div", { class: "pi-muted", text: safeText(data.map || warriorState.map || "?") + " · " + formatNumber(xp / memberElapsed * 3600000) + " xp/h" }) : null));
    });
    body.append(memberGrid);
    if (live.length) {
      const tiles = make("div", { class: "pi-stats-tiles" });
      tiles.append(trioStatsTile("Gold / hour", formatNumber(goldRate), formatNumber(summary.gold) + " looted this session", "#8a7a2c"),
        trioStatsTile("XP / hour", formatNumber(xpRate), formatNumber(summary.xp) + " earned this session", "var(--gx-tint-edge)"),
        trioStatsTile("Time to level (Warrior)", timeToLevel === null ? "--" : merchantDuration(timeToLevel), "at the current XP rate"),
        trioStatsTile("Kills", formatNumber(summary.kills), formatNumber(killRate) + " / hour"),
        trioStatsTile("Largest gold drop", formatNumber(summary.largestGoldDrop)),
        trioStatsTile("Items looted", formatNumber(itemTotal), Object.keys(summary.itemCounts).length + " kinds"));
      body.append(tiles);
      const graphs = make("div", { class: "pi-stats-graphs" });
      const goldGraph = make("section", {}, make("div", { class: "pi-stats-caption", text: "Gold / hour (5 min window)" }), trioStatsSparkline(trioStatsRateSeries(members, "gold"), "#e5c23c"));
      const xpGraph = make("section", {}, make("div", { class: "pi-stats-caption", text: "XP / hour (5 min window)" }), trioStatsSparkline(trioStatsRateSeries(members, "xp"), "var(--gx-lime)"));
      graphs.append(goldGraph, xpGraph); body.append(graphs);
      const damageRows = Object.keys(summary.damage).sort((a, b) => summary.damage[b].score - summary.damage[a].score).slice(0, 8);
      if (damageRows.length) {
        const damage = section("DAMAGE & HEALING"); const table = make("div", { class: "pi-stats-damage" });
        ["Player", "DPS", "Total damage", "Heal / s"].forEach((label) => table.append(make("span", { class: "pi-stats-table-head", text: label })));
        damageRows.forEach((name) => { const record = summary.damage[name]; const value = record.entry; const seconds = Math.max(1, (record.updatedAt - timestamp(value.since || record.updatedAt)) / 1000); const damageTotal = (Number(value.damage) || 0) + (Number(value.damageReturn) || 0) + (Number(value.reflect) || 0); table.append(make("span", { class: "pi-stats-name", text: name }), make("span", { class: "pi-stats-number", text: formatNumber(damageTotal / seconds) }), make("span", { class: "pi-stats-number", text: formatNumber(damageTotal) }), make("span", { class: "pi-stats-number", text: Number(value.heal) ? formatNumber(Number(value.heal) / seconds) : "--" })); });
        damage.append(table); body.append(damage);
      }
      const lists = make("div", { class: "pi-stats-lists" });
      const monsterNames = new Map((trioGameData.monsters || []).map((monster) => [monster.type, monster.name || monster.type]));
      const itemNames = (name) => gameCatalogItem(name)?.name || name;
      lists.append(make("section", {}, make("div", { class: "pi-stats-heading", text: "Kills by monster" }), trioStatsTopList(summary.mobKills, 10, (type) => monsterNames.get(type) || type)),
        make("section", {}, make("div", { class: "pi-stats-heading", text: "Loot" }), trioStatsTopList(summary.itemCounts, 10, itemNames)));
      body.append(lists);
    }
    const training = (entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? ".LoneWolf." : ".Trio.") + "trainingStats") || entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? "_LoneWolf" : "") + ".Combat.trainingStats"))?.value || {};
    const performance = (entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? ".LoneWolf." : ".Trio.") + "targetPerformance") || entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? "_LoneWolf" : "") + ".Combat.targetPerformance"))?.value || {};
    const warriorMode = stateFor(LEADER_NAME);
    const targetType = warriorMode.selectedMonster && warriorMode.selectedMonster !== "auto" ? warriorMode.selectedMonster : null;
    const targetName = targetType ? (trioGameData.monsters.find((monster) => monster.type === targetType)?.name || targetType) : "Auto target";
    const measured = section("MEASURED TARGETS");
    measured.append(make("div", { class: "pi-stats-targets" },
      make("div", {}, make("div", { class: "pi-stats-caption", text: "Current target" }), make("strong", { text: targetName })),
      make("div", {}, make("div", { class: "pi-stats-caption", text: "Hunt mode" }), make("strong", { text: warriorMode.monsterMode === "auto" || !warriorMode.monsterMode ? "Auto" : "Manual" }))));
    const measuredRows = Object.keys(isObject(training) ? training : {}).map((type) => {
      const entryValue = training[type] || {}; const kills = Math.max(0, Number(entryValue.kills) || 0); const averageMs = Math.max(0, Number(entryValue.averageMs) || (kills ? Number(entryValue.totalMs) / kills : 0));
      const sample = performance[type] || {}; const minutes = Math.max(0, Number(sample.elapsedMs) || 0) / 60000;
      return { type, name: trioGameData.monsters.find((monster) => monster.type === type)?.name || type, kills, averageSeconds: averageMs / 1000, xpPerMinute: minutes >= 2 ? (Number(sample.xp) || 0) / minutes : null, goldPerMinute: minutes >= 2 ? (Number(sample.gold) || 0) / minutes : null };
    }).sort((a, b) => b.kills - a.kills || a.name.localeCompare(b.name)).slice(0, 12);
    if (!measuredRows.length) measured.append(make("div", { class: "pi-stats-no-data", text: "No completed target samples yet." }));
    else {
      const table = make("div", { class: "pi-stats-measured" });
      ["Target", "Kills", "Avg kill", "XP/min", "Gold/min"].forEach((label) => table.append(make("span", { class: "pi-stats-table-head", text: label })));
      measuredRows.forEach((row) => table.append(make("span", { class: "pi-stats-name", style: { color: row.type === targetType ? "#ef7a4d" : "var(--gx-text)" }, text: row.name }), make("span", { class: "pi-stats-number", text: formatNumber(row.kills) }), make("span", { class: "pi-stats-number", text: row.averageSeconds ? row.averageSeconds.toFixed(1) + "s" : "--" }), make("span", { class: "pi-stats-number", text: row.xpPerMinute === null ? "--" : formatNumber(row.xpPerMinute) }), make("span", { class: "pi-stats-number", text: row.goldPerMinute === null ? "--" : formatNumber(row.goldPerMinute) })));
      measured.append(table);
    }
    body.append(measured); content.append(body);
  }
  /** A bag or bank slot. `picked` marks it, `onClick` makes it a button. */
  function itemSlot(item, index, { picked = false, onClick = null, title = "" } = {}) {
    const slot = make("button", { type: "button", class: "pi-bank-slot" + (item ? " has-item" : "") });
    slot.disabled = !item || !onClick;
    if (!item) { slot.title = title || "Empty slot " + (index + 1); return slot; }
    const level = Number(item.level) || 0, quantity = Number(item.q ?? item.quantity) || 1;
    slot.title = [title, merchantLootItemLabel(item.name) + (level ? " +" + level : "") + (quantity > 1 ? " \u00d7" + quantity : ""), item.stat_type ? item.stat_type.toUpperCase() + " scroll" : "", item.p || "", item.l ? "locked" : ""].filter(Boolean).join(" \u00b7 ");
    slot.setAttribute("aria-label", slot.title);
    slot.append(gameIcon(gameCatalogItem(item.name)?.skin || item.name, "pi-bank-slot-icon", item));
    if (level) slot.append(make("span", { class: "pi-bank-slot-level", text: "+" + level }));
    if (quantity > 1) slot.append(make("span", { class: "pi-bank-slot-quantity", text: String(quantity) }));
    if (picked) Object.assign(slot.style, { borderColor: "#62d985", background: "#16301f" });
    if (onClick) { slot.setAttribute("aria-pressed", String(picked)); slot.addEventListener("click", onClick); }
    return slot;
  }
  const altsState = { data: null, name: "", profiles: {}, error: "" };
  async function altsRequest(path, body) {
    const response = await fetch("/pi-account/" + path, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" } : { cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.ok) throw new Error(payload.error || "The characters could not be read");
    return payload;
  }
  async function altsLoad() { altsState.data = await altsRequest("characters"); }
  async function altsProfile(name, panel) {
    altsState.error = "";
    try { altsState.profiles[name] = (await altsRequest("characters/" + encodeURIComponent(name))).profile; } catch (error) { altsState.error = error.message; }
    if (altsState.name === name && panel.isConnected) renderActive(panel);
  }
  function altsBankTabs() {
    const saved = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2"))?.value, bank = isObject(saved?.value) ? saved.value : saved;
    if (Array.isArray(bank?.tabs)) return bank.tabs.map((tab, index) => ({ pack: tab.name || "items" + (tab.index ?? index), slots: bankTabSlots(tab).map((item) => item && { ...(item.metadata || {}), ...item, l: item.l || item.locked, q: item.q ?? item.quantity }) }));
    const snapshot = entry("MerchantBankUI.BankSnapshot.v1")?.value || {};
    return Object.keys(snapshot).filter((key) => /^items\d+$/.test(key) && Array.isArray(snapshot[key])).sort((a, b) => a.slice(5) - b.slice(5)).map((pack) => ({ pack, slots: snapshot[pack] }));
  }
  const logistics = { fetch: new Map(), store: new Map(), target: "" };
  const storageRecord = () => entry(MERCHANT_NAME + ".StorageAlt.bags")?.value || null;
  /** What the storage trips are doing, or how the last one went. */
  function storageTripLine(panel) {
    const record = storageRecord(), order = record?.order, last = record?.last;
    if (!order && !last) return null;
    const count = (order?.fetch ? formatNumber(order.fetch) + " to the bank" : "") + (order?.fetch && order.store ? ", " : "") + (order?.store ? formatNumber(order.store) + " to " + order.name : "");
    const text = order ? order.name + " \u00b7 " + count + ": " + (order.phase === "waiting" ? "waiting until the Merchant is free." : "moving items at the bank. The Merchant is offline until it is done.") + (order.auto ? " Asked for by the Merchant." : "") + (record.waiting?.length ? " " + record.waiting.length + " more trips after this." : "")
      : "Last trip (" + last.name + ", " + formatTime(last.finishedAt) + "): " + last.message + (last.missed?.length ? " \u2014 " + last.missed.map((item) => merchantLootItemLabel(item.name) + (item.level ? " +" + item.level : "")).join(", ") : "");
    const line = make("div", { class: "stor-line" + (order ? " on" : last.ok ? "" : " bad") }, make("span", { text }));
    if (order?.phase === "waiting") line.append(themedButton("CANCEL", () => storageSend(panel, { op: "cancel" })));
    return line;
  }
  async function storageSend(panel, ...requests) {
    try {
      for (const body of requests) altsState.data = await altsRequest("storage", body);
      activeSnapshot = await readSnapshot();
      renderActive(panel);
    } catch (error) { statusNode(panel, error.message, true); }
  }
  const storagePickKey = (name, item) => name + ":" + item.slot + ":" + item.name;
  /** One trip for each character that something is picked from, or that gets something. */
  function storageGo(panel) {
    const { fetch, store, target } = logistics, trips = new Map(), trip = (name) => trips.get(name) || trips.set(name, { op: "order", name, fetch: [], store: [] }).get(name);
    fetch.forEach(({ owner, item: { name, level, q, slot } }) => trip(owner).fetch.push({ name, level, q, slot }));
    store.forEach(({ name, level, q, pack, slot }) => trip(target).store.push({ name, level, q, pack, slot }));
    fetch.clear();
    store.clear();
    return storageSend(panel, ...trips.values());
  }
  /** The storage characters with their names and bags. A click marks what should go to the bank. */
  function storageShelf(panel) {
    const record = storageRecord(), characters = record?.characters || [], shelf = make("div", { class: "stor-shelf" });
    const known = new Set(characters.flatMap((character) => character.items.map((item) => storagePickKey(character.name, item))));
    Array.from(logistics.fetch.keys()).filter((key) => !known.has(key)).forEach((key) => logistics.fetch.delete(key));
    characters.forEach(({ name, size, items }) => {
      const grid = make("div", { class: "pi-bank-grid" }), free = items.filter((item) => !item.l), all = free.length > 0 && free.slice(0, 40).every((item) => logistics.fetch.has(storagePickKey(name, item)));
      const set = (item, on) => { const key = storagePickKey(name, item); if (!on) logistics.fetch.delete(key); else if (Array.from(logistics.fetch.values()).filter((pick) => pick.owner === name).length < 40) logistics.fetch.set(key, { owner: name, item }); };
      const bySlot = new Map(items.map((item) => [item.slot, item]));
      for (let index = 0; index < size; index += 1) {
        const item = bySlot.get(index) || null, picked = Boolean(item && logistics.fetch.has(storagePickKey(name, item)));
        grid.append(itemSlot(item, index, { picked, onClick: item && !item.l ? () => { set(item, !picked); renderActive(panel); } : null }));
      }
      const head = make("div", { class: "stor-head" }, make("b", { text: name }), make("span", { class: "pi-muted", text: size ? items.length + "/" + size : "bag not read yet" }));
      if (free.length) head.append(themedButton(all ? "NONE" : "ALL", () => { free.forEach((item) => set(item, !all)); renderActive(panel); }));
      shelf.append(make("section", { class: "stor-char" }, head, grid));
    });
    return shelf;
  }
  /** Moves items between the storage characters and the bank. */
  function renderLogistics(content, panel) {
    if (panel) panel._bankSignature = bankSignature().contents;
    const record = storageRecord(), characters = record?.characters || [], body = make("div", { class: "pi-body" }), line = storageTripLine(panel);
    if (line) body.append(line);
    if (!characters.length) {
      body.append(make("div", { class: "pi-sub", text: "No storage character yet. Open Characters, choose a merchant that you do not play, and tick \u201cUse only for storage\u201d. Its bag then shows up here and in the Bank window." }), themedButton("OPEN CHARACTERS", () => switchTab(panel, "alts"), "primary"));
      return content.append(body);
    }
    if (!characters.some((character) => character.name === logistics.target)) logistics.target = characters[0].name;
    const { fetch, store, target } = logistics, home = characters.find((character) => character.name === target);
    const room = home.size - home.items.length + Array.from(fetch.values()).filter((pick) => pick.owner === target).length;
    const tabs = altsBankTabs(), space = tabs.reduce((sum, tab) => sum + tab.slots.filter((item) => !item).length, 0) + store.size;
    const go = themedButton([fetch.size ? fetch.size + " TO THE BANK" : "", store.size ? store.size + " TO " + target.toUpperCase() : ""].filter(Boolean).join(" + ") || "CLICK ITEMS TO MOVE THEM", () => storageGo(panel), "primary");
    go.disabled = !fetch.size && !store.size || store.size > room || fetch.size > space;
    const auto = make("input", { type: "checkbox", checked: record.auto !== false });
    auto.addEventListener("change", () => storageSend(panel, { op: "auto", on: auto.checked }));
    loginOnly(auto);
    const bar = make("div", { class: "stor-bar" }, go);
    if (fetch.size || store.size) bar.append(themedButton("CLEAR", () => { fetch.clear(); store.clear(); renderActive(panel); }));
    bar.append(make("label", {}, auto, make("span", { text: "Bring what the Merchant needs by itself" })));
    if (store.size > room) bar.append(make("span", { class: "stor-warn", text: target + " has room for " + room + "." }));
    if (fetch.size > space) bar.append(make("span", { class: "stor-warn", text: "The bank has room for " + space + "." }));
    const banks = make("div", { class: "stor-banks" });
    tabs.forEach(({ pack, slots }) => {
      const grid = make("div", { class: "pi-bank-grid" });
      slots.forEach((item, index) => {
        const key = pack + ":" + index, picked = store.has(key);
        grid.append(itemSlot(item, index, { picked, onClick: item && !item.l ? () => { if (picked) store.delete(key); else if (store.size < 40) store.set(key, { ...item, pack, slot: index }); renderActive(panel); } : null }));
      });
      banks.append(make("section", {}, make("div", { class: "pi-section-title", text: pack + " \u00b7 " + slots.filter(Boolean).length + "/" + slots.length }), grid));
    });
    const to = make("select", { "aria-label": "Storage character that gets the items" }, ...characters.map(({ name }) => make("option", { value: name, text: name })));
    to.value = target;
    to.addEventListener("change", () => { logistics.target = to.value; renderActive(panel); });
    body.append(bar, make("div", { class: "pi-muted", text: "The Merchant logs off for a minute or two, the storage character moves the items at the bank, and the Merchant comes back." }),
      make("div", { class: "stor-sides" }, make("div", { class: "stor-left" }, make("div", { class: "stor-title", text: "Storage characters" }), storageShelf(panel)),
        make("div", { class: "stor-right" }, make("div", { class: "stor-title" }, make("span", { text: "Bank \u00b7 to " }), to), banks)));
    content.append(body);
  }
  /** Every character of the account with gear and bag, also offline. Merchants who are not played can be tagged to store things. */
  function renderAlts(content, panel) {
    const state = altsState, body = make("div", { class: "pi-body" }), list = state.data?.characters || [];
    if (!list.some((character) => character.name === state.name)) state.name = list.find((character) => !character.online)?.name || list[0]?.name || "";
    const tabs = make("div", { class: "pi-catalog-toolbar" });
    list.forEach((character) => {
      const button = themedButton(character.name + " \u00b7 " + (GEAR_TIER_CLASS_LABELS[character.class] || "Merchant") + " " + character.level + (character.tagged ? " \u00b7 storage" : ""), () => {
        state.name = character.name; renderActive(panel);
        void altsProfile(character.name, panel);
      }, character.name === state.name ? "primary" : "normal");
      tabs.append(button);
    });
    body.append(tabs);
    const current = list.find((character) => character.name === state.name), profile = state.profiles[state.name];
    const line = storageTripLine(panel);
    if (line) body.append(line);
    if (current) {
      const tag = make("input", { type: "checkbox", checked: current.tagged, disabled: !current.tagged && !!current.problem });
      tag.addEventListener("change", () => storageSend(panel, { op: tag.checked ? "tag" : "untag", name: current.name }));
      loginOnly(tag);
      body.append(make("label", { style: { display: "flex", gap: "8px", alignItems: "center", margin: "2px 0 10px" } }, tag, make("span", { text: "Use " + current.name + " only for storage" }),
        make("span", { class: "pi-muted", text: current.tagged ? "It stays offline. Its bag shows in the Bank window, and what the Merchant needs from it is brought to the bank." : current.problem ? "Not possible: " + current.problem.replace(/^./, (letter) => letter.toLowerCase()) + "." : "" })));
    }
    if (state.error) body.append(make("div", { class: "pi-muted", style: { color: "#fbbf24" }, text: state.error }));
    if (!profile) body.append(make("div", { class: "pi-muted", text: current ? "Reading " + current.name + "\u2026" : "Reading the characters\u2026" }));
    else {
      body.append(make("div", { class: "pi-muted", text: (profile.online ? "Online" : "Offline") + " \u00b7 " + formatNumber(profile.gold) + " gold \u00b7 " + (profile.map || "?") + (profile.savedAt ? " \u00b7 saved by the game " + new Date(profile.savedAt).toLocaleString() : "") }));
      const worn = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand", "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves", "elixir"];
      const gear = make("div", { class: "pi-bank-grid", style: { gridTemplateColumns: "repeat(4,42px)" } });
      worn.forEach((slot, index) => gear.append(itemSlot(profile.equipment[slot], index, { title: slot.replace(/^./, (letter) => letter.toUpperCase()) + (profile.equipment[slot] ? "" : ": empty") })));
      const bag = make("div", { class: "pi-bank-grid" });
      profile.inventory.forEach((item, index) => bag.append(itemSlot(item, index)));
      body.append(make("div", { style: { display: "flex", flexWrap: "wrap", gap: "18px" } },
        make("div", {}, make("div", { class: "pi-section-title", text: "Gear" }), gear),
        make("div", {}, make("div", { class: "pi-section-title", text: "Bag \u00b7 " + profile.inventory.filter(Boolean).length + "/" + profile.inventory.length }), bag)));
      if (current?.tagged) body.append(make("div", { style: { marginTop: "12px" } }, themedButton("MOVE ITEMS (LOGISTICS)", () => switchTab(panel, "logistics"), "primary")));
    }
    content.append(body);
  }
  /** Keeps the window up to date without redrawing it under the user's hands. */
  function altsWatch(panel) {
    if (panel._altsWatch) return;
    panel._altsWatch = window.setInterval(async () => {
      if (!panel.isConnected) return window.clearInterval(panel._altsWatch);
      if (!altsState.data?.order || document.hidden) return;
      const before = JSON.stringify(altsState.data.order);
      try { await altsLoad(); } catch (_) { return; }
      if (JSON.stringify(altsState.data.order) === before) return;
      if (!altsState.data.order) { activeSnapshot = await readSnapshot().catch(() => activeSnapshot); void altsProfile(altsState.name, panel); }
      renderActive(panel);
    }, 4000);
  }

  const dropState = { item: "", search: "", luck: null, kills: null, measured: null };
  /** The chance that one roll on this table gives the item, for tables that a drop opens. */
  function dropTableShare(name, itemId, depth = 0) {
    const table = trioGameData.drops?.tables?.[name];
    if (!Array.isArray(table) || depth > 4) return 0;
    const sum = table.reduce((total, row) => total + Number(row[0] || 0), 0);
    return sum ? table.reduce((total, row) => total + Number(row[0] || 0) * (row[1] === itemId ? 1 : row[1] === "open" ? dropTableShare(row[2], itemId, depth + 1) : 0), 0) / sum : 0;
  }
  /** Chance per kill of a level 1 monster with this luck, by the server's rules: map drops grow with the monster's HP. */
  function dropChance(monster, itemId, luck) {
    const drops = trioGameData.drops || {}, maps = drops.spawns?.[monster.id] || [];
    const miss = (table, factor) => (Array.isArray(table) ? table : []).reduce((left, row) => {
      const share = row[1] === itemId ? 1 : row[1] === "open" ? dropTableShare(row[2], itemId) : 0;
      return share ? left * (1 - Math.min(1, Number(row[0]) * luck * factor) * share) : left;
    }, 1);
    const own = miss(monster.drops, 1), hp = Number(monster.hp) / 1000;
    const everywhere = maps.length ? miss(drops.maps?.global, hp) * miss(drops.maps?.global_static, 1) : 1;
    const best = maps.map((map) => ({ map, left: miss(drops.maps?.[map], hp) })).sort((a, b) => a.left - b.left)[0];
    return { chance: 1 - own * everywhere * (best ? best.left : 1), map: best && best.left < 1 ? best.map : maps[0] || "" };
  }
  /** Kills in a row until the item has dropped with this probability. */
  const dropKills = (chance, sure) => chance >= 1 ? 1 : Math.ceil(Math.log(1 - sure) / Math.log(1 - chance));
  /** Team kills per hour. Every member counts the same kill, so the sum is divided by the team. */
  async function dropMeasure(panel) {
    try {
      const stats = await fetch("/pi-monitor/stats?summary=1").then((response) => response.json());
      const [monster, kills] = Object.entries(stats.breakdowns?.["1h"]?.kills || {}).sort((a, b) => b[1] - a[1])[0] || [];
      dropState.measured = monster ? { monster, kills: Math.round(kills / Math.max(1, activeTrioTeam().length)) } : {};
    } catch (_) { dropState.measured = {}; }
    if (panel.isConnected) renderActive(panel);
  }
  function renderDropCalculator(content, panel) {
    const state = dropState, body = make("div", { class: "pi-body" });
    if (!state.measured) { state.measured = {}; void dropMeasure(panel); }
    const lucks = activeTrioTeam().map((member) => Number(publisherEntry(member.name, "Dashboard.v2")?.value?.modifiers?.luckPercent)).filter(Number.isFinite);
    const teamLuck = lucks.length ? Math.round(100 + lucks.reduce((a, b) => a + b, 0) / lucks.length) : 100;
    const luck = state.luck ?? teamLuck, kills = state.kills ?? state.measured.kills ?? 600;
    const search = make("input", { type: "search", placeholder: "Which item are you after?", value: state.search });
    const box = (label, value, title, change) => {
      const input = make("input", { type: "number", min: "1", value: String(value), title, style: { width: "92px", minWidth: "0", flex: "none" } });
      input.addEventListener("change", () => { change(Math.max(1, Number(input.value) || 0) || null); paint(); });
      return make("label", { class: "pi-muted", style: { display: "flex", gap: "6px", alignItems: "center" } }, label, input);
    };
    const luckBox = box("Luck %", luck, "Average of the team right now", (value) => { state.luck = value; });
    const killBox = box("Kills per hour", kills, state.measured.monster ? "Your team's last hour" : "Your guess", (value) => { state.kills = value; });
    body.append(make("div", { class: "pi-catalog-toolbar" }, search, luckBox, killBox));
    const results = make("div", {});
    const monsters = Array.isArray(trioGameData.bestiary) ? trioGameData.bestiary : [];
    const paint = () => {
      results.replaceChildren();
      const query = state.search.trim().toLowerCase();
      if (!state.item) {
        const known = new Set();
        const read = (table) => (Array.isArray(table) ? table : []).forEach((row) => { if (gameCatalogItem(row[1])) known.add(row[1]); });
        monsters.forEach((monster) => read(monster.drops));
        Object.values(trioGameData.drops?.maps || {}).forEach(read);
        Object.values(trioGameData.drops?.tables || {}).forEach(read);
        const found = Array.from(known, (id) => ({ id, label: merchantLootItemLabel(id) })).filter(({ id, label }) => query && (label + " " + id).toLowerCase().includes(query)).sort((a, b) => a.label.localeCompare(b.label)).slice(0, 40);
        const grid = make("div", { class: "pi-drop-grid" });
        found.forEach(({ id, label }) => {
          const card = make("button", { type: "button", class: "pi-drop-card", style: { textAlign: "left", cursor: "pointer", color: "var(--gx-text)" } }, gameIcon(gameCatalogItem(id)?.skin || id, "pi-catalog-icon"), make("div", { class: "pi-drop-name", text: label }));
          card.addEventListener("click", () => { state.item = id; state.search = label; search.value = label; paint(); });
          grid.append(card);
        });
        results.append(found.length ? grid : make("div", { class: "pi-muted", text: query ? "No monster drops an item with this name." : "Type a name. You get every monster that drops it, how many kills it takes on average, and how long that is for your team." }));
        return;
      }
      const power = (state.luck ?? teamLuck) / 100, pace = state.kills ?? state.measured.kills ?? 600;
      const farmed = new Set((trioGameData.monsters || []).map((monster) => monster.type)), direct = (monster) => (monster.drops || []).some((row) => row[1] === state.item || row[1] === "open" && dropTableShare(row[2], state.item));
      const rows = monsters.filter((monster) => farmed.has(monster.id) && Number(monster.respawn) !== 0 && !monster.definition?.stationary || direct(monster) && Number(monster.xp) > 0).map((monster) => ({ monster, ...dropChance(monster, state.item, power) })).filter(({ chance }) => chance > 0).sort((a, b) => b.chance - a.chance).slice(0, 60);
      const hours = (count, respawn) => { const value = count * Math.max(1 / pace, respawn > 200 ? respawn / 3600 : 0); return value < 1 ? Math.max(1, Math.round(value * 60)) + " min" : value < 48 ? value.toFixed(1) + " h" : formatNumber(Math.round(value / 24)) + " days"; };
      const table = make("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: "12px" } });
      const cells = (tag, values) => make("tr", {}, ...values.map((value, index) => make(tag, { style: { textAlign: index ? "right" : "left", padding: "5px 7px", borderBottom: "1px solid var(--gx-edge)", color: tag === "th" ? "var(--gx-lime)" : "var(--gx-text)", fontWeight: tag === "th" ? "700" : "400" } }, value)));
      table.append(cells("th", ["Monster", "HP", "Chance per kill", "Kills, average", "Kills for 90%", "Time, average"]));
      rows.forEach(({ monster, chance, map }) => table.append(cells("td", [
        make("span", { style: { display: "flex", alignItems: "center", gap: "8px" } }, gameIcon(monster.skin, "pi-catalog-icon"), make("span", {}, monster.name, make("div", { class: "pi-muted", text: map }))),
        formatNumber(monster.hp), "1 in " + formatNumber(Math.max(1, Math.round(1 / chance))), formatNumber(Math.ceil(1 / chance)), formatNumber(dropKills(chance, 0.9)), hours(1 / chance, Number(monster.respawn) || 0)])));
      results.append(rows.length ? table : make("div", { class: "pi-muted", text: "No monster drops this item." }),
        make("div", { class: "pi-muted", style: { marginTop: "8px" }, text: "The time uses the same kills per hour for every monster" + (state.measured.monster ? " (your last hour: " + formatNumber(state.measured.kills) + ", mostly " + state.measured.monster + ")" : "") + ", so lower it for tough ones. Rare monsters count with their respawn time. Luck is the team's average. Monsters above level 1 drop more." }));
    };
    search.addEventListener("input", () => { state.search = search.value; state.item = ""; paint(); });
    body.append(results);
    content.append(body);
    paint();
  }

  const STAT_SCROLL_REQUEST_KEY = MERCHANT_NAME + ".StatScroll.request";
  const STAT_SCROLL_STATUS_KEY = MERCHANT_NAME + ".StatScroll.status";
  const STAT_SCROLL_NEEDED = [1, 10, 100, 1000, 9999];
  const STAT_MAIN = { warrior: "str", paladin: "str", rogue: "dex", ranger: "dex", mage: "int", priest: "int", merchant: "int" };
  const statScrollPicks = new Map(), statScrollFinal = new Set();
  function statScrollSignature() { return JSON.stringify([entry(STAT_SCROLL_STATUS_KEY)?.value, entry(STAT_SCROLL_REQUEST_KEY)?.value, statScrollRows({}).map(({ key, scrolled }) => key + scrolled)]); }
  /** The stat a piece gives at its level, once a stat scroll is on it. */
  function statScrollPoints(definition, level) {
    const step = Number(definition.upgrade?.stat) || 0;
    let points = Number(definition.stat) || 0;
    for (let at = 1; at <= level; at++) points += Math.round(step * ([, , , , , , , 1.25, 1.5, 2, 3, 1.25, 1.25][at] || 1)) + (step && at >= 7 ? 1 : 0);
    return points;
  }
  /** Every worn piece that can take a stat scroll, with the level it is meant to reach: the upgrade list, else the Gear Tiers guide. */
  function statScrollRows(settings) {
    const rules = settings.production?.upgradeRules || [];
    return activeTrioTeam().flatMap((member) => {
      const state = characterStateFor(member.name), gear = state?.equipment?.slots || state?.equipment || {}, ctype = state?.ctype || member.ctype || member.role;
      return Object.entries(gear).flatMap(([slot, item]) => {
        const definition = item?.name && upgradeGoalItem(item.name);
        if (!definition?.stat || /^trade/.test(slot)) return [];
        const level = Number(item.level) || 0, guide = (GEAR_TIER_GUIDE[ctype]?.tiers || []).flat().join(" ").split(" ").map(gearTierItem).filter((piece) => piece?.name === item.name).map((piece) => piece.level || 0);
        const rule = Math.max(0, ...rules.filter((entry) => entry?.name === item.name).map((entry) => Number(entry.maxLevel) || 0));
        const grades = definition.grades || [], grade = grades.filter((from) => level >= from).length;
        return [{ key: member.name + ":" + slot + ":" + item.name + "+" + level, member: member.name, ctype, slot, name: item.name, level, scrolled: item.stat_type || item.metadata?.stat_type || "",
          goal: rule || Math.max(0, ...guide.filter((at) => at)), listed: rule > 0, needed: STAT_SCROLL_NEEDED[Math.min(4, grade)], points: statScrollPoints(definition, level) }];
      });
    });
  }
  function statScrollRender(body, panel, settings) {
    const status = entry(STAT_SCROLL_STATUS_KEY)?.value, request = entry(STAT_SCROLL_REQUEST_KEY)?.value;
    const running = isObject(status) && !status.finishedAt, waiting = isObject(request) && request.op === "start" && request.id !== status?.id && Date.now() - Number(request.requestedAt) < 600000;
    body.append(make("div", { class: "pi-sub", text: "Armor with a stat bonus gives nothing for it until a stat scroll is on it. The Merchant buys the scrolls, fetches the piece, adds the stat and brings it back." }));
    if (running || waiting || isObject(status)) {
      const failed = (status?.items || []).filter((item) => item.why);
      const box = make("div", { style: { margin: "8px 0", padding: "8px 10px", borderRadius: "6px", border: "1px solid " + (running || waiting ? "var(--gx-lime)" : "var(--gx-edge)"), background: "var(--gx-card)", fontSize: "11px" } },
        make("div", { style: { color: "var(--gx-lime)", fontWeight: "700" }, text: waiting && !running ? "Waiting for the Merchant to pick this up..." : running ? status.step : status.message }),
        ...failed.map((item) => make("div", { style: { color: "#fbbf24", marginTop: "3px" }, text: item.member + ", " + merchantLootItemLabel(item.name) + " +" + item.level + ": " + item.why })));
      if (running) box.append(themedButton("STOP", () => void statScrollSend(panel, { op: "stop" }), "danger"));
      body.append(box);
    }
    const rows = statScrollRows(settings), price = Number(upgradeGoalItem("strscroll")?.g) || 8000, stock = (stat) => marketOwned().get(marketKey({ name: stat + "scroll" })) || 0;
    if (!rows.length) { body.append(make("div", { class: "pi-muted", text: "No gear of the team can be read right now." })); return; }
    const ready = (row) => !row.scrolled && (row.goal > 0 && row.level >= row.goal || !row.listed && statScrollFinal.has(row.key));
    const table = make("div", { style: { display: "grid", gridTemplateColumns: "26px 34px minmax(150px,1fr) 78px minmax(170px,1fr) 150px", gap: "6px 8px", alignItems: "center", fontSize: "11px", marginTop: "8px" } });
    const total = make("span", {}), start = themedButton("ADD STATS", () => {
      const picked = rows.filter((row) => statScrollPicks.has(row.key) && ready(row)), bill = cost(picked);
      void statScrollSend(panel, { op: "start", maxGold: bill.gold, items: picked.map((row) => ({ member: row.member, slot: row.slot, name: row.name, level: row.level, stat: statScrollPicks.get(row.key) })) });
      statScrollPicks.clear();
    }, "primary");
    const cost = (picked) => {
      const need = {};
      picked.forEach((row) => { const stat = statScrollPicks.get(row.key); need[stat] = (need[stat] || 0) + row.needed; });
      const buy = Object.entries(need).map(([stat, count]) => [stat, Math.max(0, count - stock(stat))]);
      return { gold: buy.reduce((sum, [stat, count]) => sum + (stat === "vit" ? 0 : count * price), 0), vit: buy.find(([stat, count]) => stat === "vit" && count > 0)?.[1] || 0 };
    };
    const sum = () => {
      const picked = rows.filter((row) => statScrollPicks.has(row.key) && ready(row)), bill = cost(picked);
      total.textContent = picked.length ? picked.length + " picked \u00b7 " + formatNumber(bill.gold) + " gold for scrolls" + (bill.vit ? " \u00b7 " + bill.vit + " VIT scrolls missing, no vendor sells them" : "") : "Tick what should get its stat.";
      start.disabled = !picked.length || bill.vit > 0 || running || waiting;
    };
    let shown = "";
    rows.forEach((row) => {
      if (shown !== row.member) { shown = row.member; table.append(make("strong", { style: { gridColumn: "1 / -1", color: "#ffd98a", marginTop: "6px" }, text: row.member })); }
      const tick = make("input", { type: "checkbox", checked: statScrollPicks.has(row.key), disabled: !ready(row), "aria-label": "Add a stat to " + row.name });
      const stat = make("select", { "aria-label": "Stat" }, ...["str", "int", "dex", "vit"].map((name) => make("option", { value: name, text: name.toUpperCase() })));
      stat.value = statScrollPicks.get(row.key) || STAT_MAIN[row.ctype] || "str";
      stat.disabled = !ready(row);
      const change = () => { if (tick.checked) statScrollPicks.set(row.key, stat.value); else statScrollPicks.delete(row.key); sum(); };
      tick.addEventListener("change", change); stat.addEventListener("change", change);
      let note;
      if (row.scrolled) note = make("span", { style: { color: "#62d985" }, text: "Has " + row.scrolled.toUpperCase() });
      else if (row.listed || row.goal && row.level >= row.goal) note = make("span", { style: { color: row.level >= row.goal ? "#62d985" : "#fbbf24" }, text: row.level >= row.goal ? "Goal +" + row.goal + " reached" : "Goal is +" + row.goal + ", waits" });
      else {
        const final = make("input", { type: "checkbox", checked: statScrollFinal.has(row.key) });
        final.addEventListener("change", () => { if (final.checked) statScrollFinal.add(row.key); else { statScrollFinal.delete(row.key); statScrollPicks.delete(row.key); } renderActive(panel); });
        note = make("label", { style: { display: "flex", gap: "5px", alignItems: "center", cursor: "pointer" } }, final, make("span", { text: "+" + row.level + " is final" + (row.goal ? " (Gear Tiers says +" + row.goal + ")" : " (no goal set)") }));
      }
      table.append(tick, merchantUpgradeSmallIcon(merchantItemMeta(row.name)?.skin || row.name, 28), make("span", { text: merchantLootItemLabel(row.name) + " +" + row.level }), row.scrolled ? make("span", {}) : stat, note,
        make("span", { style: { textAlign: "right", color: "var(--gx-dim)" }, text: "+" + row.points + (row.scrolled ? "" : " \u00b7 " + row.needed + " scroll" + (row.needed > 1 ? "s" : "")) }));
    });
    body.append(table, make("div", { style: { display: "flex", gap: "12px", alignItems: "center", marginTop: "12px" } }, start, total));
    sum();
  }
  async function statScrollSend(panel, request) {
    try {
      await writeEntries({ [STAT_SCROLL_REQUEST_KEY]: { id: "stat:" + Date.now() + ":" + Math.floor(Math.random() * 1000000), source: "CaracAL+", requestedAt: Date.now(), ...request } });
      activeSnapshot = await readSnapshot();
      renderActive(panel);
      statusNode(panel, request.op === "stop" ? "Told the Merchant to stop. Gear he holds is brought back first." : "Sent to the Merchant. He starts when his current job is done.");
    } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
  }

  const LUCKY_SLOT_IMPORT_KEY = MERCHANT_NAME + ".LuckySlotCalibration.lucky_slot_calibration_rolls_v2";
  const LUCKY_HUNT_KEY = MERCHANT_NAME + ".LuckySlotCalibration.hunt";
  /** Roll counts from an export of the calibration tool, or from its raw saved data. */
  function luckySlotParse(text) {
    let data;
    try { data = JSON.parse(text); } catch (_) { throw new Error("This is not the exported text. Copy all of it."); }
    const slots = isObject(data?.slotData) ? data.slotData : data, rolls = {};
    Object.entries(isObject(slots) ? slots : {}).forEach(([slot, seen]) => {
      const total = Math.floor(Number(seen?.total) || 0);
      if (!/^\d+$/.test(slot) || Number(slot) > 41 || total <= 0) return;
      rolls[slot] = { zero: Math.min(total, Math.max(0, Math.floor(Number(seen.zero) || 0))), high: Math.min(total, Math.max(0, Math.floor(Number(seen.high) || 0))), total };
    });
    if (!Object.keys(rolls).length) throw new Error("No rolls were found in this text.");
    return rolls;
  }
  function luckySlotSection(panel, mode) {
    const status = entry(MERCHANT_NAME + ".LuckySlotCalibration.status")?.value, section = make("div", { class: "m3-upgrade-section" }, make("div", { class: "m3-upgrade-title", text: "Lucky slot" }));
    const line = (text, color = "#cbd5e1") => section.append(make("div", { text, style: { fontSize: "11px", color, marginBottom: "4px" } }));
    if (mode === "off") line("Switched off in Safety & Scrolls. Items are upgraded where they lie.", "#fbbf24");
    else if (status?.found) line("Slot " + status.best + " is your Merchant's lucky slot (" + (100 * status.chance).toFixed(1) + "% sure). Every upgrade is made there.", "#62d985");
    else line("Not known yet. Most likely slot " + (status?.best ?? "?") + " (" + (100 * (status?.chance || 0)).toFixed(1) + "%) after " + formatNumber(status?.total || 0) + " rolls. The Merchant tries likely slots with his normal upgrades.", "var(--gx-lime)");
    if (status?.odds) {
      const grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(14, 1fr)", gap: "3px", margin: "6px 0" } });
      status.odds.forEach((chance, slot) => grid.append(make("div", { title: "Slot " + slot + " \u00b7 " + (100 * chance).toFixed(2) + "% \u00b7 " + (status.rolls?.[slot] || 0) + " rolls", text: String(slot),
        style: { textAlign: "center", fontSize: "9px", padding: "3px 0", borderRadius: "3px", border: "1px solid " + (slot === status.best ? "#ffd98a" : "var(--gx-edge)"), background: "rgba(98,217,133," + Math.min(0.85, chance * 3).toFixed(2) + ")" } })));
      section.append(grid);
    }
    const saved = (() => { try { return luckySlotParse(window.localStorage.getItem(LUCKY_SLOT_IMPORT_KEY) || "null"); } catch (_) { return null; } })();
    const load = async (text) => {
      try {
        const rolls = luckySlotParse(text);
        await writeEntries({ [LUCKY_SLOT_IMPORT_KEY]: rolls });
        settingsDirty = false;
        activeSnapshot = await readSnapshot();
        renderActive(panel);
        statusNode(panel, "Loaded " + formatNumber(Object.values(rolls).reduce((total, seen) => total + seen.total, 0)) + " rolls. The Merchant reads them within a few seconds.");
      } catch (error) { statusNode(panel, error.message, true); }
    };
    const known = entry(LUCKY_SLOT_IMPORT_KEY)?.value;
    const area = make("textarea", { placeholder: "Paste the text from Lucky Calibration, Options, Export Data", rows: 3, style: { width: "100%", boxSizing: "border-box", background: "var(--gx-bg)", color: "var(--gx-text)", border: "1px solid var(--gx-edge)", borderRadius: "4px", font: "10px var(--gx-font)" } });
    area.addEventListener("input", () => { settingsDirty = area.value.length > 0; });
    const details = make("details", {}, make("summary", { style: { cursor: "pointer", fontSize: "11px", color: "var(--gx-lime)" }, text: isObject(known) ? "Replace the loaded calibration data" : "Load calibration data" }), area, themedButton("LOAD", () => load(area.value), "primary"));
    const hunt = entry(LUCKY_HUNT_KEY)?.value;
    if (isObject(hunt)) line(hunt.finishedAt ? "Last search: " + hunt.message : hunt.step + " \u00b7 " + formatNumber(hunt.spent) + " gold spent");
    if (mode !== "off" && (!status?.found || isObject(hunt) && !hunt.finishedAt)) {
      const running = isObject(hunt) && !hunt.finishedAt;
      if (!running) line("The Merchant can look for it now: he upgrades cheap helmets to +1 and sells them again. Usually 2,500 to 6,000 rolls, 6 to 15M gold and a few hours between his other jobs. Every roll is saved, so it can be stopped at any time.");
      section.append(make("div", { style: { margin: "6px 0" } }, themedButton(running ? "STOP THE SEARCH" : "FIND THE LUCKY SLOT", async () => {
        try {
          await writeEntries({ [MERCHANT_NAME + ".LuckySlotCalibration.huntRequest"]: { id: "CaracAL+:" + Date.now(), op: running ? "stop" : "start", source: "CaracAL+", requestedAt: Date.now(), maxGold: 30000000 } });
          statusNode(panel, running ? "Told the Merchant to stop." : "Sent to the Merchant. He starts when his current job is done, and stops at 30M gold.");
        } catch (error) { statusNode(panel, error.message || "Could not reach the Merchant.", true); }
      }, running ? "normal" : "primary")));
    }
    if (saved && !isObject(known)) section.append(themedButton("LOAD THE DATA FOUND IN THIS BROWSER", () => load(JSON.stringify(saved)), "primary"));
    section.append(details);
    return section;
  }
  function renderMail(content, panel) {
    const body = make("div", { class: "pi-body" });
    if (signedOut()) {
      const button = make("button", { type: "button", class: "login-open", text: "Sign in" });
      button.addEventListener("click", () => window.PiOpenLogin?.());
      body.append(make("div", { class: "pi-headline", text: "Mail" }), make("div", { class: "pi-sub", text: "Messages are personal, so they can only be read after signing in." }), button);
      return content.append(body);
    }
    body.append(make("div", { class: "pi-headline", text: "Mail" }), make("div", { class: "pi-sub", text: "Account mail from CaracAL.Mail.v1. Unread: " + formatNumber(mailState.count) + (mailState.error ? " · " + mailState.error : "") }));
    const toolbar = make("div", { class: "pi-catalog-toolbar" });
    toolbar.append(themedButton("REFRESH INBOX", async () => { try { statusNode(panel, "Refreshing account mail..."); await readMail(); renderActive(panel); } catch (error) { statusNode(panel, error.message, true); } }, "primary"));
    body.append(toolbar);
    const compose = make("form", { class: "pi-mail-compose" });
    const recipient = make("input", { type: "text", placeholder: "Recipient character" });
    const subject = make("input", { type: "text", placeholder: "Subject" });
    const message = make("textarea", { placeholder: "Message", rows: "3" });
    compose.append(make("div", { class: "pi-section-title", text: "SEND MAIL" }), recipient, subject, message, themedButton("SEND", () => {
      sendMerchantAction(panel, "mail", { operation: "send", to: recipient.value.trim(), subject: subject.value.trim(), message: message.value });
    }, "primary"));
    compose.addEventListener("submit", (event) => event.preventDefault());
    body.append(compose);
    const list = make("div", { class: "pi-mail-list" });
    const messages = Array.isArray(mailState.messages) ? mailState.messages : [];
    if (!messages.length) list.append(make("div", { class: "pi-muted", text: mailState.error || "No mail is currently addressed to the configured characters." }));
    messages.forEach((mail) => {
      const card = make("article", { class: "pi-mail-card" });
      card.append(make("div", { class: "pi-mail-head" }, make("span", { text: safeText(mail.from || "Unknown sender") + " → " + safeText(mail.to || "") }), make("span", { text: mail.sent ? formatTime(Date.parse(mail.sent)) : "—" })), make("div", { class: "pi-mail-subject", text: mail.subject || "(no subject)" }), make("div", { class: "pi-mail-message", text: mail.message || "" }));
       if (mail.item) card.append(make("div", { class: "pi-mail-attachment" }, gameIcon(mail.item.skin || mail.item.name, "pi-catalog-icon"), make("span", { text: "Attachment · " + safeText(mail.item.name || "item") + (mail.taken ? " · collected" : " · available") })));
       const actions = make("div", { class: "pi-catalog-toolbar" });
       if (mail.item && !mail.taken) actions.append(themedButton("COLLECT ATTACHMENT", () => sendMerchantAction(panel, "mail", { operation: "take", id: mail.id }), "primary"));
       actions.append(themedButton("DELETE", () => sendMerchantAction(panel, "mail", { operation: "delete", id: mail.id })));
       card.append(actions);
       list.append(card);
    });
    body.append(list, sourceNote("/pi-account/mail", "Server-side Adventure Land mail snapshot · " + formatNumber(mailState.count) + " messages"));
    content.append(body);
  }
  /**
   * Build large card grids a slice per frame so the window opens immediately instead of
   * blocking while thousands of icons are created. A newer paint cancels the older one.
   */
  function appendCardsChunked(grid, list, build) {
    const token = (grid.__chunkToken = (grid.__chunkToken || 0) + 1);
    let index = 0;
    const step = () => {
      if (grid.__chunkToken !== token || !grid.isConnected && index > 0) return;
      const fragment = document.createDocumentFragment();
      for (const end = Math.min(index + 48, list.length); index < end; index += 1) fragment.append(build(list[index]));
      grid.append(fragment);
      if (index < list.length) window.requestAnimationFrame(step);
    };
    step();
  }
  function renderCatalog(content) {
    const body = make("div", { class: "pi-body" });
    const items = Array.isArray(trioGameData.items) ? trioGameData.items : [];
    body.append(
      make("div", { class: "pi-headline", text: "Equipment Catalog" }),
      make("div", { class: "pi-sub", text: "Browse the cached Adventure Land item catalog. Open an item to see its stats, drop sources and odds, and crafting recipe." }),
    );
    const toolbar = make("div", { class: "pi-catalog-toolbar" });
    const search = make("input", { type: "search", placeholder: "Search items by name or id…" });
    const typeSelect = make("select", {});
    const types = [...new Set(items.map((item) => item.type).filter(Boolean))].sort();
    typeSelect.append(make("option", { value: "", text: "All item types" }));
    types.forEach((type) => typeSelect.append(make("option", { value: type, text: type })));
    const left = make("select", {}), right = make("select", {});
    items.forEach((item) => {
      const option = make("option", { value: item.id, text: item.name + " [" + item.id + "]" });
      left.append(option.cloneNode(true));
      right.append(option.cloneNode(true));
    });
    const compareDetail = make("div", { class: "pi-catalog-detail", hidden: true });
    const compare = () => {
      const firstItem = items.find((item) => item.id === left.value);
      const secondItem = items.find((item) => item.id === right.value);
      if (!firstItem || !secondItem) return;
      compareDetail.hidden = false;
      compareDetail.replaceChildren(
        make("strong", { text: "Comparison" }),
        make(
          "div",
          { class: "pi-grid two" },
          make(
            "div",
            { class: "pi-card" },
            gameIcon(firstItem.skin, "pi-catalog-icon", firstItem),
            make("div", { class: "pi-value", text: firstItem.name }),
            make("div", { class: "pi-muted", text: firstItem.type + " · " + formatNumber(firstItem.value) + "g · stack " + formatNumber(firstItem.stack) }),
          ),
          make(
            "div",
            { class: "pi-card" },
            gameIcon(secondItem.skin, "pi-catalog-icon", secondItem),
            make("div", { class: "pi-value", text: secondItem.name }),
            make("div", { class: "pi-muted", text: secondItem.type + " · " + formatNumber(secondItem.value) + "g · stack " + formatNumber(secondItem.stack) }),
          ),
        ),
      );
    };
    toolbar.append(search, typeSelect, left, right, themedButton("COMPARE", compare, "primary"));
    body.append(toolbar);
    const grid = make("div", { class: "pi-catalog-grid" });
    let activeModal = null;
    const closeModal = () => {
      if (!activeModal) return;
      activeModal.remove();
      activeModal = null;
    };
    const statOrder = [
      "equip_slot", "stackable", "max_stack_size", "tier", "scroll", "stat", "str", "dex", "int", "vit", "for", "hp", "mp", "attack", "frequency", "range", "armor", "resistance", "apiercing", "rpiercing", "pnresistance", "firesistance", "fzresistance", "phresistance", "stresistance", "evasion", "miss", "reflection", "crit", "critdamage", "lifesteal", "manasteal", "speed", "luck", "gold", "xp", "ability", "attr0", "attr1", "buy", "id",
    ];
    const statRank = new Map(statOrder.map((key, index) => [key, index]));
    const ignoredStats = new Set(["skin", "skin_a", "skin_c", "skin_r", "name", "explanation", "type", "g", "s", "grades", "upgrade", "compound", "level"]);
    const catalogDrops = CATALOG_ACQUISITION_DATA.drops || {};
    const findTableRewards = (tableName, itemId, visited = new Set(), depth = 0) => {
      if (!tableName || depth > 8 || visited.has(tableName)) return [];
      const table = Array.isArray(catalogDrops[tableName])
        ? catalogDrops[tableName]
        : (Array.isArray(catalogDrops.maps?.[tableName]) ? catalogDrops.maps[tableName] : null);
      if (!table) return [];
      const totalWeight = table.reduce((sum, row) => sum + (Array.isArray(row) && Number(row[0]) > 0 ? Number(row[0]) : 0), 0);
      if (!totalWeight) return [];
      const nextVisited = new Set(visited);
      nextVisited.add(tableName);
      const matches = [];
      table.forEach((row) => {
        if (!Array.isArray(row) || row.length < 2) return;
        const weight = Number(row[0]);
        if (!(weight > 0)) return;
        const conditionalChance = weight / totalWeight;
        if (row[1] === itemId) {
          matches.push({ chance: conditionalChance, tables: [tableName], quantity: row[2] });
        } else if (row[1] === "open" && row[2]) {
          findTableRewards(row[2], itemId, nextVisited, depth + 1).forEach((match) => {
            matches.push({ chance: conditionalChance * match.chance, tables: [tableName, ...match.tables], quantity: match.quantity });
          });
        }
      });
      return matches;
    };
    const formatCatalogChance = (value) => {
      const chance = Number(value);
      if (!Number.isFinite(chance)) return "Odds unavailable";
      if (chance <= 0) return "0%";
      if (chance >= 1) return chance === 1 ? "100% · guaranteed" : "100%+ · rate " + formatNumber(chance);
      const percent = chance * 100;
      const digits = percent >= 10 ? 2 : percent >= 1 ? 3 : percent >= 0.01 ? 4 : 6;
      const text = percent.toFixed(digits).replace(/\.?0+$/, "");
      return text + "% · 1 in " + Math.max(1, Math.round(1 / chance)).toLocaleString();
    };
    const catalogDropSources = (item) => {
      const monsters = Array.isArray(trioGameData.bestiary) ? trioGameData.bestiary : trioGameData.monsters;
      const sourceRows = [];
      const seenSources = new Set();
      const addSource = (source) => {
        const key = [source.monster?.id, source.category, source.map || "", source.path, source.chance, source.conditionalChance || ""].join("|");
        if (seenSources.has(key)) return;
        seenSources.add(key);
        sourceRows.push(source);
      };
      const addTableRewards = (rows, monster, category, baseMultiplier = 1, map = "", locations = []) => {
        if (!Array.isArray(rows)) return;
        rows.forEach((row) => {
          if (!Array.isArray(row) || row.length < 2) return;
          const rate = Number(row[0]);
          if (!(rate > 0)) return;
          if (row[1] === item.id) {
            addSource({ monster, category, map, locations, path: "Direct", chance: rate * baseMultiplier, quantity: row[2] });
            return;
          }
          if (row[1] === "open" && row[2]) {
            findTableRewards(row[2], item.id).forEach((match) => {
              addSource({ monster, category, map, locations, path: "Opens " + match.tables.join(" → "), chance: rate * baseMultiplier * match.chance, conditionalChance: match.chance, quantity: match.quantity });
            });
            return;
          }
          const container = gameCatalogItem(row[1]);
          if (!container || !["box", "misc"].includes(container.type)) return;
          findTableRewards(row[1], item.id).forEach((match) => {
            addSource({ monster, category: "Container drop", map, locations, path: "Drops " + container.name + "; item is inside " + match.tables.join(" → "), chance: rate * baseMultiplier * match.chance, containerChance: rate * baseMultiplier, conditionalChance: match.chance, quantity: match.quantity });
          });
        });
      };
      const mapMonsters = CATALOG_ACQUISITION_DATA.mapMonsters || {};
      const mapNamesByMonster = new Map();
      Object.entries(mapMonsters).forEach(([mapName, packs]) => (packs || []).forEach((pack) => {
        if (!pack?.type) return;
        if (!mapNamesByMonster.has(pack.type)) mapNamesByMonster.set(pack.type, []);
        mapNamesByMonster.get(pack.type).push(mapName);
      }));
      monsters.forEach((monster) => {
        const definition = isObject(monster.definition) ? monster.definition : {};
        const spawnMaps = [...new Set(mapNamesByMonster.get(monster.id) || [])].sort();
        const locations = [...new Set([
          ...(Array.isArray(definition.locations) ? definition.locations.map((location) => location?.map) : []),
          ...spawnMaps,
        ].filter(Boolean))].sort();
        addTableRewards(monster.drops, monster, "Monster drop", 1, "", locations);
        const homeRows = catalogDrops.monsters_home_server?.[monster.id];
        addTableRewards(homeRows, monster, "Home-server drop", 1, "", locations);
        const hpMultiplier = Number(monster.hp) > 0 ? Number(monster.hp) / 1000 : 1;
        ["global_static", "global"].forEach((tableName) => {
          addTableRewards(catalogDrops.maps?.[tableName], monster, tableName === "global_static" ? "Global static drop" : "Global map drop", hpMultiplier, "", locations);
        });
        spawnMaps.forEach((mapName) => {
          const mapRows = catalogDrops.maps?.[mapName];
          if (mapRows) addTableRewards(mapRows, monster, "Map drop", hpMultiplier, mapName, [mapName]);
        });
      });
      return sourceRows.sort((left, right) => Number(right.chance) - Number(left.chance) || String(left.monster?.name || "").localeCompare(String(right.monster?.name || "")) || left.path.localeCompare(right.path));
    };
    const catalogSection = (title, content) => make("section", { class: "pi-catalog-acquisition" }, make("div", { class: "pi-catalog-acquisition-title", text: title }), content);
    const displayValue = (key, value) => {
      if (typeof value === "boolean") return value ? "Yes" : "No";
      if (Array.isArray(value)) return value.map((entry) => Array.isArray(entry) ? entry.join(" ") : String(entry)).join(", ");
      if (isObject(value)) return JSON.stringify(value);
      if (typeof value === "number") return formatNumber(value);
      return safeText(value);
    };
    const inspect = (item) => {
      closeModal();
      const definition = isObject(item.definition) ? item.definition : {};
      const stackSize = Number(definition.s || item.stack || 0);
      const display = {
        ...definition,
        stackable: stackSize > 1,
        ...(stackSize > 1 ? { max_stack_size: stackSize } : {}),
      };
      const stats = Object.entries(display)
        .filter(([key, value]) => !ignoredStats.has(key) && value !== undefined && value !== null && value !== "")
        .sort(([leftKey], [rightKey]) => (statRank.get(leftKey) ?? Number.MAX_SAFE_INTEGER) - (statRank.get(rightKey) ?? Number.MAX_SAFE_INTEGER) || leftKey.localeCompare(rightKey));
      const statGrid = make("div", { class: "pi-catalog-stat-grid" });
      stats.forEach(([key, value]) => statGrid.append(make("div", { class: "pi-catalog-stat" }, make("span", { class: "pi-catalog-stat-key", text: key.replaceAll("_", " ") }), make("span", { class: "pi-catalog-stat-value", text: displayValue(key, value) }))));
      const dropSources = catalogDropSources(item);
      const dropGrid = make("div", { class: "pi-catalog-acquisition-grid" });
      dropSources.forEach((source) => {
        const monster = source.monster;
        const odds = source.containerChance !== undefined
          ? "Container " + formatCatalogChance(source.containerChance) + " · inside " + formatCatalogChance(source.conditionalChance) + " · combined " + formatCatalogChance(source.chance)
          : (source.conditionalChance !== undefined
            ? "Overall " + formatCatalogChance(source.chance) + " · within table " + formatCatalogChance(source.conditionalChance)
            : "Drop chance " + formatCatalogChance(source.chance));
        const meta = [source.category, source.map, source.path, source.quantity > 1 ? "quantity ×" + formatNumber(source.quantity) : "", source.locations?.length ? "Found on " + source.locations.join(", ") : "Location not listed in cached map data"]
          .filter(Boolean).join(" · ");
        dropGrid.append(make("div", { class: "pi-catalog-source-card" }, gameIcon(monster?.skin || monster?.id, "pi-catalog-icon"), make("div", {}, make("div", { class: "pi-catalog-source-name", text: monster?.name || monster?.id || "Unknown source" }), make("div", { class: "pi-catalog-source-odds", text: odds }), make("div", { class: "pi-catalog-source-meta", text: meta }))));
      });
      const sourceVersionMatches = Number(trioGameData.version) === Number(CATALOG_ACQUISITION_DATA.version);
      const dropSummary = dropSources.length
        ? dropGrid
        : make("div", { class: "pi-muted", text: "No monster or map drop source for this item is listed in the cached game data." });
      const dropNote = make("div", { class: "pi-catalog-acquisition-note", text: (sourceVersionMatches
        ? "Game data v" + CATALOG_ACQUISITION_DATA.version
        : "Odds tables v" + CATALOG_ACQUISITION_DATA.version + " do not match the live catalog v" + (trioGameData.version ?? "unknown") + "; these acquisition details may be out of date.") + ". Loot-table odds are conditional; map drops are scaled by monster HP. Current event and server modifiers can change actual odds." });
      const dropsSection = catalogSection("Drop sources", [dropSummary, dropNote]);
      const recipe = CATALOG_ACQUISITION_DATA.craft?.[item.id];
      const recipeBody = make("div", {});
      if (recipe && Array.isArray(recipe.items) && recipe.items.length) {
        const recipeGrid = make("div", { class: "pi-catalog-recipe-grid" });
        recipe.items.forEach((ingredient) => {
          if (!Array.isArray(ingredient) || ingredient.length < 2) return;
          const quantity = Number(ingredient[0]) || 1;
          const ingredientId = String(ingredient[1]);
          const ingredientItem = gameCatalogItem(ingredientId);
          const ingredientName = ingredientItem?.name || ingredientId;
          const level = Number(ingredient[2]) > 0 ? " +" + Number(ingredient[2]) : "";
          recipeGrid.append(make("div", { class: "pi-catalog-recipe-item" }, gameIcon(ingredientItem?.skin || ingredientId, "pi-catalog-icon", ingredientItem), make("div", { class: "pi-catalog-recipe-name", text: formatNumber(quantity) + " × " + ingredientName + level })));
        });
        recipeBody.append(recipeGrid, make("div", { class: "pi-catalog-acquisition-note", text: "Crafting cost: " + formatNumber(recipe.cost || 0) + " gold" + (recipe.quest ? " · Quest: " + String(recipe.quest).replaceAll("_", " ") : "") + " · game data v" + CATALOG_ACQUISITION_DATA.version }));
      } else {
        recipeBody.append(make("div", { class: "pi-muted", text: "No crafting recipe is listed for this item in game data v" + CATALOG_ACQUISITION_DATA.version + "." }));
      }
      const craftingSection = catalogSection("Crafting", recipeBody);
      const modal = make("div", { class: "pi-catalog-modal", role: "dialog", "aria-modal": "true", "aria-label": item.name });
      const modalCard = make("div", { class: "pi-catalog-modal-card" });
      const closeButton = themedButton("×", closeModal);
      closeButton.className += " pi-catalog-modal-close";
      closeButton.title = "Close item details";
      const header = make("div", { class: "pi-catalog-modal-head" }, gameIcon(item.skin, "pi-catalog-icon", item), make("div", { class: "pi-catalog-modal-title" }, item.name, make("div", { class: "pi-muted", text: item.id + " · " + item.type + " · " + formatNumber(item.value) + "g" })), closeButton);
      modalCard.append(header, make("div", { class: "pi-muted", text: stackSize > 1 ? "Item stats · maximum stack " + formatNumber(stackSize) : "Item stats" }));
      if (item.explanation) modalCard.append(make("div", { class: "pi-catalog-explanation", text: item.explanation }));
      modalCard.append(stats.length ? statGrid : make("div", { class: "pi-muted", text: "No additional stat fields are present in the cached game definition." }));
      modalCard.append(dropsSection, craftingSection);
      modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
      modal.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });
      modal.tabIndex = -1;
      modal.append(modalCard);
      body.append(modal);
      activeModal = modal;
      modal.focus();
    };
    const paint = () => {
      closeModal();
      grid.replaceChildren();
      const query = search.value.trim().toLowerCase();
      const type = typeSelect.value;
      const matches = items.filter((item) => (!query || `${item.name} ${item.id}`.toLowerCase().includes(query)) && (!type || item.type === type));
      appendCardsChunked(grid, matches, (item) => {
        const card = make("button", { type: "button", class: "pi-catalog-card", title: item.id });
        card.append(gameIcon(item.skin, "pi-catalog-icon", item), make("div", { class: "pi-catalog-name", text: item.name }), make("div", { class: "pi-catalog-meta", text: item.type + (item.value ? " · " + formatNumber(item.value) + "g" : "") }));
        card.addEventListener("click", () => inspect(item));
        return card;
      });
      if (!matches.length) grid.append(make("div", { class: "pi-muted", text: "No items match the current search." }));
    };
    search.addEventListener("input", paint);
    typeSelect.addEventListener("change", paint);
    body.append(grid, compareDetail, sourceNote("/pi-game-data/trio", "Cached game data · " + formatNumber(items.length) + " items"));
    content.append(body);
    paint();
  }
  function skillVisualSkin(skill) {
    return String(skill?.skin || skill?.definition?.skin || skill?.id || "");
  }
  function renderSkills(content, panel) {
    const body = make("div", { class: "pi-body" });
    const skills = Array.isArray(merchantSkillsState?.skills) && merchantSkillsState.skills.length
      ? merchantSkillsState.skills
      : (Array.isArray(trioGameData.skills) ? trioGameData.skills : []);
    const classNames = Object.fromEntries((trioGameData.classes || []).map((item) => [item.id, item.name]));
    body.append(
      make("div", { class: "pi-headline", text: "Class Skills" }),
      make("div", { class: "pi-sub", text: merchantSkillsState?.live ? "Live skill definitions from the active merchant runtime." : "Browse the cached class-bound and shared game skills." }),
      themedButton("REFRESH LIVE SKILLS", async () => {
        try { statusNode(panel, "Reading live skills from the merchant runtime..."); await readMerchantSkillsState(); renderActive(panel); }
        catch (error) { statusNode(panel, error.message, true); }
      }, "primary"),
    );
    const toolbar = make("div", { class: "pi-catalog-toolbar" });
    const search = make("input", { type: "search", placeholder: "Search classes or skills…" });
    toolbar.append(search); body.append(toolbar);
    const groups = make("div", {});
    const detail = make("div", { class: "pi-catalog-detail pi-skill-detail", hidden: true, role: "dialog", "aria-label": "Skill details" });
    const paintDetail = () => {
      const skill = skills.find((candidate) => candidate.id === selectedSkillId);
      if (!skill) { detail.hidden = true; detail.replaceChildren(); return; }
      detail.hidden = false;
      const close = themedButton("×", () => { selectedSkillId = null; paintDetail(); });
      close.className += " pi-catalog-modal-close";
      const definition = isObject(skill.definition) ? skill.definition : {};
      const stats = Object.entries({ range: skill.range, mp: skill.mp, cooldown: skill.cooldown, ...definition })
        .filter(([key, value]) => !["skin", "name", "explanation"].includes(key) && value !== undefined && value !== null && value !== "")
        .map(([key, value]) => make("div", { class: "pi-catalog-stat" }, make("span", { class: "pi-catalog-stat-key", text: key.replaceAll("_", " ") }), make("span", { class: "pi-catalog-stat-value", text: typeof value === "object" ? JSON.stringify(value) : String(value) })));
      detail.replaceChildren(
        make("div", { class: "pi-skill-detail-head" }, gameIcon(skillVisualSkin(skill), "pi-catalog-icon", { isSkill: true, id: skill.id }), make("div", { class: "pi-skill-detail-title" }, skill.name, make("div", { class: "pi-muted", text: skill.id + " · " + (skill.classes.join(", ") || "shared") })), close),
        skill.explanation ? make("div", { class: "pi-catalog-explanation", text: skill.explanation }) : null,
        stats.length ? make("div", { class: "pi-catalog-stat-grid" }, stats) : make("div", { class: "pi-muted", text: "No additional definition fields were published for this skill." }),
      );
    };
    const paint = () => {
      groups.replaceChildren();
      const query = search.value.trim().toLowerCase();
      const filtered = skills.filter((skill) => `${skill.name} ${skill.id} ${skill.classes.join(" ")}`.toLowerCase().includes(query));
      const grouped = new Map();
      filtered.forEach((skill) => {
        const names = skill.classes.length ? skill.classes : ["shared"];
        names.forEach((id) => { if (!grouped.has(id)) grouped.set(id, []); grouped.get(id).push(skill); });
      });
      [...grouped.entries()].sort((left, right) => left[0].localeCompare(right[0])).forEach(([id, entries]) => {
        const block = make("section", { class: "pi-class-block" }, make("div", { class: "pi-class-title", text: classNames[id] || (id === "shared" ? "Shared actions" : id) }));
        const grid = make("div", { class: "pi-catalog-grid" });
        entries.forEach((skill) => {
          const card = make("button", { type: "button", class: "pi-catalog-card", title: skill.id });
          card.append(gameIcon(skillVisualSkin(skill), "pi-catalog-icon", { isSkill: true, id: skill.id }), make("div", { class: "pi-catalog-name", text: skill.name }), make("div", { class: "pi-catalog-meta", text: (skill.range ? "Range " + skill.range : "No range") + (skill.mp ? " · " + skill.mp + " MP" : "") }));
          card.addEventListener("click", () => { selectedSkillId = skill.id; paintDetail(); detail.scrollIntoView({ block: "nearest" }); });
          grid.append(card);
        });
        block.append(grid); groups.append(block);
      });
      if (!groups.childElementCount) groups.append(make("div", { class: "pi-muted", text: "No skills match the current search." }));
      paintDetail();
    };
    search.addEventListener("input", paint);
    body.append(groups, detail, sourceNote("/pi-game-data/trio", "Cached game data · " + formatNumber(skills.length) + " skills")); content.append(body); paint();
  }
  /** Normalizes a monster's drop table entries from cached game data. */
  function bestiaryDropsFor(monster) {
    const definition = isObject(monster?.definition) ? monster.definition : {};
    const rawDrops = Array.isArray(monster?.drops)
      ? monster.drops
      : (Array.isArray(definition.drops) ? definition.drops : (Array.isArray(definition.drop) ? definition.drop : []));
    return rawDrops.map((drop) => {
      if (Array.isArray(drop)) return { chance: drop[0], itemId: drop[1] };
      if (!isObject(drop)) return null;
      return { chance: first(drop.chance, drop.rate, drop.probability), itemId: first(drop.item, drop.itemId, drop.id, drop.name) };
    }).filter((drop) => drop && drop.itemId).map((drop) => {
      const item = gameCatalogItem(drop.itemId);
      return { chance: Number(drop.chance), itemId: drop.itemId, item, itemName: item?.name || drop.itemId };
    });
  }

  /** Extracts spawn locations and unique map names for a monster. */
  function bestiaryLocationsFor(monster) {
    const definition = isObject(monster?.definition) ? monster.definition : {};
    const raw = Array.isArray(definition.locations) ? definition.locations : (Array.isArray(definition.locs) ? definition.locs : []);
    const maps = [...new Set(raw.map((loc) => loc?.map).filter(Boolean))];
    const destination = raw.find((loc) => loc && loc.map && Number.isFinite(Number(loc.x)) && Number.isFinite(Number(loc.y))) || null;
    return { maps, destination, count: raw.length };
  }

  /** Classifies a monster for Bestiary filter chips and badges. */
  function bestiaryKindFor(monster, bossIds) {
    const def = isObject(monster?.definition) ? monster.definition : {};
    if (bossIds.has(monster.id) || def.boss || def.global || Number(monster.hp) >= 500000) return "boss";
    if (def.cooperative) return "coop";
    if (Number(monster.attack) <= 450 && Number(monster.hp) <= 35000 && !def.rage) return "safe";
    return "hunt";
  }

  /** Renders the upgraded split-pane Bestiary & Farm Planner dashboard. */
  function renderBestiary(content, panel) {
    const monsters = Array.isArray(trioGameData.bestiary) ? trioGameData.bestiary : trioGameData.monsters;
    const bossIds = new Set((trioGameData.bossTiers || []).flatMap((tier) => (tier.bosses || []).map((entry) => entry.id || entry.type || entry)));
    const lootSettings = merchantLootContext().settings;
    const formatDropChance = (value) => {
      const chance = Number(value);
      if (!Number.isFinite(chance)) return "Chance unavailable";
      if (chance <= 0) return "0%";
      if (chance >= 1) return "100%";
      const percent = chance * 100;
      const decimals = percent >= 10 ? 2 : percent >= 1 ? 3 : percent >= 0.01 ? 4 : 6;
      return percent.toFixed(decimals).replace(/\.?(0+)$/, "") + "% · 1 in " + Math.max(1, Math.round(1 / chance)).toLocaleString();
    };
    const enriched = monsters.map((monster) => {
      const def = isObject(monster.definition) ? monster.definition : {};
      const drops = bestiaryDropsFor(monster);
      const loc = bestiaryLocationsFor(monster);
      const kind = bestiaryKindFor(monster, bossIds);
      const hp = Math.max(1, Number(monster.hp) || 0);
      const xp = Number(monster.xp) || 0;
      const gold = Number(first(monster.gold, def.gold, 0)) || 0;
      const searchText = [monster.name, monster.id, ...loc.maps, ...drops.map((d) => `${d.itemName} ${d.itemId}`)].join(" ").toLowerCase();
      return { monster, def, drops, loc, kind, hp, xp, gold, xpPerK: (xp / hp) * 1000, goldPerK: (gold / hp) * 1000, searchText };
    });

    const shell = make("div", { class: "bs-shell" });
    const top = make("div", { class: "bs-top" });
    const search = make("input", { type: "search", class: "bs-input", placeholder: "Search monster, map, or drop item…", value: bestiarySearch });
    const sortSelect = make("select", { class: "bs-select" });
    [["name", "Sort: Name A–Z"], ["xp", "Sort: Highest XP"], ["xpPerK", "Sort: XP / 1k HP"], ["hp", "Sort: Highest HP"], ["drops", "Sort: Most Drops"]].forEach(([val, label]) => {
      sortSelect.append(make("option", { value: val, text: label, selected: bestiarySort === val }));
    });
    const searchRow = make("div", { class: "bs-search-row" },
      search,
      sortSelect,
      make("button", { type: "button", class: "bs-btn", text: "Trio Hunt" }),
      make("button", { type: "button", class: "bs-btn", text: "Drop Calc" }),
    );
    searchRow.children[2].addEventListener("click", () => openDashboard("trio-hunt-menu"));
    searchRow.children[3].addEventListener("click", () => switchTab(panel, "drop-calculator"));

    const chipsRow = make("div", { class: "bs-chips" });
    top.append(searchRow, chipsRow);

    const split = make("div", { class: "bs-split" });
    const listPane = make("div", { class: "bs-list" });
    const detailPane = make("div", { class: "bs-detail" });
    split.append(listPane, detailPane);
    shell.append(top, split);
    content.append(shell);

    const renderDetail = (record) => {
      detailPane.replaceChildren();
      if (!record) {
        detailPane.append(make("div", { class: "pi-muted", style: { padding: "24px", textAlign: "center" }, text: "Select a monster from the list to inspect stats, efficiency, and drops." }));
        return;
      }
      const { monster, def, drops, loc, kind, hp, xp, gold, xpPerK, goldPerK } = record;
      const avatar = make("div", { class: "bs-hero-avatar" }, gameIcon(monster.skin));
      const subPills = make("div", { class: "bs-hero-sub" },
        make("span", { class: "bs-map-pill", text: monster.id }),
        make("span", { class: `bs-badge is-${kind}`, text: kind === "boss" ? "Boss" : kind === "coop" ? "Co-op" : kind === "safe" ? "Safe Trio" : "Huntable" }),
        ...loc.maps.slice(0, 4).map((mapName) => make("span", { class: "bs-map-pill", text: mapName })),
        def.respawn ? make("span", { class: "bs-map-pill", text: `Respawn ${formatNumber(def.respawn)}s` }) : null,
      );
      const actions = make("div", { class: "bs-actions" });
      const targetBtn = make("button", { type: "button", class: "bs-btn is-primary", text: "Set as Trio Target" });
      targetBtn.addEventListener("click", () => {
        statusNode(panel, `Sending ${monster.name} as Trio target...`);
        void sendTrioControl(panel, "hunt", { monsterMode: monster.id }).catch((err) => statusNode(panel, err.message || "Failed to set Trio target.", true));
      });
      actions.append(targetBtn);
      if (loc.destination) {
        const navBtn = make("button", { type: "button", class: "bs-btn", text: "Navigate" });
        navBtn.addEventListener("click", () => sendMerchantAction(panel, "navigate", { destination: { map: loc.destination.map, x: Number(loc.destination.x), y: Number(loc.destination.y) } }));
        actions.append(navBtn);
      }
      detailPane.append(
        make("div", { class: "bs-hero" },
          make("div", { class: "bs-hero-id" }, avatar, make("div", {}, make("div", { class: "bs-hero-title", text: monster.name }), subPills)),
          actions,
        ),
      );

      const armor = first(monster.armor, def.armor, 0);
      const resistance = first(monster.resistance, def.resistance, 0);
      const speed = first(monster.speed, def.speed, 0);
      const statsGrid = make("div", { class: "bs-stats" },
        ...[
          ["HP", formatNumber(hp)],
          ["Attack", formatNumber(monster.attack || 0)],
          ["Armor", formatNumber(armor)],
          ["Resistance", formatNumber(resistance)],
          ["XP", formatNumber(xp)],
          ["Range / Spd", `${formatNumber(monster.range || 0)} / ${formatNumber(speed)}`],
        ].map(([k, v]) => make("div", { class: "bs-stat" }, make("div", { class: "bs-stat-k", text: k }), make("div", { class: "bs-stat-v", text: v }))),
      );
      detailPane.append(statsGrid);

      const rarest = drops.filter((d) => d.chance > 0).sort((a, b) => a.chance - b.chance)[0] || null;
      const kpiStrip = make("div", { class: "bs-kpi-strip" },
        make("div", { class: "bs-kpi" },
          make("div", { class: "bs-stat-k", text: "XP Efficiency" }),
          make("div", { class: "bs-kpi-v", style: { color: "#7dd3fc" }, text: `${formatNumber(Math.round(xpPerK))} XP / 1k HP` }),
        ),
        make("div", { class: "bs-kpi" },
          make("div", { class: "bs-stat-k", text: "Base Gold / Efficiency" }),
          make("div", { class: "bs-kpi-v", style: { color: "#fbbf24" }, text: gold > 0 ? `${formatNumber(gold)} g (${formatNumber(Math.round(goldPerK))}/1k HP)` : "Drop-driven" }),
        ),
        make("div", { class: "bs-kpi" },
          make("div", { class: "bs-stat-k", text: "Loot Table" }),
          make("div", { class: "bs-kpi-v", style: { color: "var(--gx-lime)" }, text: `${drops.length} drop${drops.length === 1 ? "" : "s"}${rarest ? ` · rarest ${(rarest.chance * 100).toFixed(rarest.chance < 0.001 ? 4 : 2).replace(/\.?0+$/, "")}%` : ""}` }),
        ),
      );
      detailPane.append(kpiStrip);

      const dropsSection = make("div", {});
      dropsSection.append(make("div", { class: "bs-sec-title" }, make("span", { text: `Loot Table & Active Policies (${drops.length})` }), make("span", { text: "Click any item for levels & sources", style: { fontWeight: "500", textTransform: "none", color: "#6f7796" } })));
      if (!drops.length) {
        dropsSection.append(make("div", { class: "pi-muted", text: "No drop table listed in the cached catalog." }));
      } else {
        const dropList = make("div", { class: "bs-drops" });
        const sortedDrops = [...drops].sort((a, b) => (b.chance || 0) - (a.chance || 0));
        sortedDrops.forEach(({ chance, itemId, item, itemName }) => {
          const policy = merchantLootAction(lootSettings, itemId);
          const bankCount = merchantLootBankCount(itemId);
          const barPct = chance > 0 ? Math.max(4, Math.min(100, Math.round((Math.log10(chance * 100000 + 1) / 5) * 100))) : 0;
          const row = make("button", { type: "button", class: "bs-drop-row", title: `Inspect ${itemName} (${itemId})` },
            gameIcon(item?.skin || itemId, "pi-catalog-icon", item),
            make("div", { style: { minWidth: "0" } },
              make("div", { class: "bs-row-name", text: itemName }),
              make("div", { class: "bs-row-meta", text: itemName === itemId ? (item?.type || "item") : `${itemId}${item?.type ? " · " + item.type : ""}` }),
            ),
            make("div", { style: { minWidth: "0" } },
              make("div", { class: "bs-row-meta", style: { color: "var(--gx-text)" }, text: formatDropChance(chance) }),
              make("div", { class: "bs-drop-bar-wrap" }, make("div", { class: "bs-drop-bar", style: { width: `${barPct}%` } })),
            ),
            make("span", { class: `bs-pol is-${policy}`, text: policy }),
            make("span", { class: "bs-row-meta", text: bankCount > 0 ? `Bank: ${formatNumber(bankCount)}` : "Bank: 0" }),
          );
          row.addEventListener("click", () => { void showGearTierItemDetails({ name: itemId }, "var(--gx-lime)", panel); });
          dropList.append(row);
        });
        dropsSection.append(dropList);
      }
      detailPane.append(dropsSection, sourceNote("/pi-game-data/trio", "Cached game data · " + formatNumber(monsters.length) + " monsters"));
    };

    const paint = () => {
      const query = search.value.trim().toLowerCase();
      bestiarySearch = search.value;
      const counts = {
        all: enriched.length,
        hunt: enriched.filter((r) => r.kind !== "boss" && r.loc.maps.length > 0).length,
        safe: enriched.filter((r) => r.kind === "safe").length,
        boss: enriched.filter((r) => r.kind === "boss").length,
        highXp: enriched.filter((r) => r.xpPerK >= 600).length,
        hasDrops: enriched.filter((r) => r.drops.length > 0).length,
      };
      chipsRow.replaceChildren();
      [["all", "All"], ["hunt", "Huntable"], ["safe", "Safe Trio"], ["boss", "Bosses"], ["highXp", "High XP/HP"], ["hasDrops", "Has Drops"]].forEach(([key, label]) => {
        const chip = make("button", { type: "button", class: "bs-chip" + (bestiaryFilter === key ? " is-active" : "") }, label, make("small", { text: String(counts[key]) }));
        chip.addEventListener("click", () => { bestiaryFilter = key; paint(); });
        chipsRow.append(chip);
      });

      let filtered = enriched.filter((r) => {
        if (query && !r.searchText.includes(query)) return false;
        if (bestiaryFilter === "hunt") return r.kind !== "boss" && r.loc.maps.length > 0;
        if (bestiaryFilter === "safe") return r.kind === "safe";
        if (bestiaryFilter === "boss") return r.kind === "boss";
        if (bestiaryFilter === "highXp") return r.xpPerK >= 600;
        if (bestiaryFilter === "hasDrops") return r.drops.length > 0;
        return true;
      });
      filtered = [...filtered].sort((a, b) => {
        if (bestiarySort === "xp") return b.xp - a.xp;
        if (bestiarySort === "xpPerK") return b.xpPerK - a.xpPerK;
        if (bestiarySort === "hp") return b.hp - a.hp;
        if (bestiarySort === "drops") return b.drops.length - a.drops.length;
        return a.monster.name.localeCompare(b.monster.name);
      });

      if (!filtered.some((r) => r.monster.id === bestiarySelectedId)) {
        bestiarySelectedId = filtered[0]?.monster.id || "";
      }
      listPane.replaceChildren();
      filtered.forEach((record) => {
        const { monster, loc, kind, hp, xp } = record;
        const active = monster.id === bestiarySelectedId;
        const row = make("button", { type: "button", class: "bs-row" + (active ? " is-active" : ""), title: monster.id },
          gameIcon(monster.skin),
          make("div", { style: { minWidth: "0" } },
            make("div", { class: "bs-row-name", text: monster.name }),
            make("div", { class: "bs-row-meta", text: `${loc.maps[0] || "special"} · ${formatNumber(hp)} HP · ${formatNumber(xp)} XP` }),
          ),
          make("span", { class: `bs-badge is-${kind}`, text: kind === "boss" ? "Boss" : kind === "coop" ? "Co-op" : kind === "safe" ? "Safe" : "Hunt" }),
        );
        row.addEventListener("click", () => {
          bestiarySelectedId = monster.id;
          listPane.querySelectorAll(".bs-row.is-active").forEach((el) => el.classList.remove("is-active"));
          row.classList.add("is-active");
          renderDetail(record);
        });
        listPane.append(row);
      });
      if (!filtered.length) {
        listPane.append(make("div", { class: "pi-muted", style: { padding: "18px", textAlign: "center" }, text: "No monsters match the current filter." }));
      }
      renderDetail(filtered.find((r) => r.monster.id === bestiarySelectedId) || null);
    };

    search.addEventListener("input", paint);
    sortSelect.addEventListener("change", () => { bestiarySort = sortSelect.value; paint(); });
    paint();

    panel.showMonsterDrops = (id) => {
      const target = enriched.find((entry) => entry.monster.id === id);
      if (target) {
        bestiaryFilter = "all";
        bestiarySearch = "";
        search.value = "";
        bestiarySelectedId = target.monster.id;
        paint();
        const activeRow = listPane.querySelector(".bs-row.is-active");
        if (activeRow) activeRow.scrollIntoView({ block: "nearest" });
      } else {
        statusNode(panel, "No Bestiary entry for " + id + " in the cached catalog.", true);
      }
    };
    if (panel.pendingMonsterId) {
      panel.showMonsterDrops(panel.pendingMonsterId);
      delete panel.pendingMonsterId;
    }
  }
  const PI_MIN_BANK_TAB_SLOTS = 42;

  function bankTabSlots(tab) {
    if (Array.isArray(tab?.slots)) {
      const capacity = Math.max(PI_MIN_BANK_TAB_SLOTS, Number(tab.capacity) || 0, tab.slots.length);
      return tab.slots.slice(0, capacity).concat(Array.from({ length: Math.max(0, capacity - tab.slots.length) }, () => null));
    }
    const items = Array.isArray(tab?.items) ? tab.items : [];
    const highestPublishedSlot = items.reduce((highest, item) => {
      const slot = Number(item?.slot);
      return Number.isInteger(slot) && slot >= 0 ? Math.max(highest, slot + 1) : highest;
    }, 0);
    const capacity = Math.max(PI_MIN_BANK_TAB_SLOTS, Number(tab?.capacity) || 0, items.length, highestPublishedSlot);
    const slots = Array.from({ length: capacity }, () => null);
    let nextOpen = 0;
    items.forEach((item) => {
      if (item === null || item === undefined || item === "") return;
      const record = isObject(item) ? item : { name: item };
      let slot = Number(record.slot);
      if (!Number.isInteger(slot) || slot < 0 || slot >= capacity || slots[slot]) {
        while (nextOpen < capacity && slots[nextOpen]) nextOpen += 1;
        slot = nextOpen;
      }
      if (slot >= 0 && slot < capacity && !slots[slot]) {
        slots[slot] = record;
        nextOpen = Math.max(nextOpen, slot + 1);
      }
    });
    return slots;
  }

  /** The bank window is redrawn only when the bank changed, so a refresh never cuts off a scroll or a typed amount. */
  function bankSignature() {
    const value = (entry("CaracAL.Bank.v2") || entry(MERCHANT_NAME + ".CaracAL.Bank.v2") || entry("CaracAL.Bank.v1") || entry("MerchantBankUI.BankSnapshot.v1"))?.value || {};
    const { __refresh, updatedAt, sourceObservedAt, accountGold, gold, ...bank } = isObject(value.value) ? value.value : value;
    return { contents: JSON.stringify([bank, storageRecord()]), gold: accountGold ?? gold ?? bank.bankGold };
  }
  function bankUnchanged(panel) {
    const { contents, gold } = bankSignature();
    if (panel._bankSignature !== contents) return false;
    const shown = panel.querySelector(".pi-current-value");
    if (shown && gold !== undefined && gold !== null) shown.textContent = formatNumber(gold);
    return true;
  }
  function renderBank(content, panel) {
    if (panel) panel._bankSignature = bankSignature().contents;
    const bankPublisher = entry("CaracAL.Bank.v2")
      || entry(MERCHANT_NAME + ".CaracAL.Bank.v2")
      || entry("CaracAL.Bank.v1")
      || entry(MERCHANT_NAME + ".CaracAL.Bank.v1")
      || entrySuffix(".CaracAL.Bank.v1");
    const bankSaved = entry("MerchantBankUI.BankSnapshot.v1") || entry(MERCHANT_NAME + ".MerchantBankUI.bankSnapshot");
    const raw = bankPublisher?.value || bankSaved?.value || {};
    const wrapper = isObject(raw?.value) ? raw.value : raw;
    const bank = isObject(wrapper) ? wrapper : {};
    const tabsData = Array.isArray(bank.tabs)
      ? bank.tabs
      : Object.keys(bank)
        .filter((key) => /^items\d+$/.test(key) && Array.isArray(bank[key]))
        .sort((a, b) => Number(a.slice(5)) - Number(b.slice(5)))
        .map((name) => ({
          name,
          index: Number(name.slice(5)),
          capacity: bank[name].length,
          used: bank[name].filter(Boolean).length,
          items: bank[name].map((item, slot) => item ? { ...(isObject(item) ? item : { name: item }), slot } : null),
        }));
    const available = bank.available !== false && (tabsData.length > 0 || bankPublisher || bankSaved);
    const gold = bank.accountGold === undefined || bank.accountGold === null ? (bank.gold === undefined || bank.gold === null ? bank.bankGold : bank.gold) : bank.accountGold;
    const totalUsed = tabsData.reduce((total, tab) => total + bankTabSlots(tab).filter(Boolean).length, 0);
    const totalCapacity = tabsData.reduce((total, tab) => total + bankTabSlots(tab).length, 0);
    const body = make("div", { class: "pi-body" });
    body.append(
      make("div", { class: "pi-headline", text: "Bank" }),
      make("div", { class: "pi-sub", text: "Server-backed bank contents from the active CaracAL bank snapshot. This view does not open the game client." }),
      make("div", { class: "pi-current" },
        make("div", { class: "pi-current-label", text: "ACCOUNT GOLD" }),
        make("div", { class: "pi-current-value", text: gold === null || gold === undefined ? "—" : formatNumber(gold) }),
      ),
      make("div", { class: "pi-muted", text: available ? formatNumber(totalUsed) + " / " + formatNumber(totalCapacity) + " slots used" : "Waiting for the server-backed bank snapshot" }),
    );
    const goldControls = make("div", { class: "pi-catalog-toolbar" });
    const goldAmount = make("input", { type: "number", min: "1", step: "1", placeholder: "Gold amount" });
    goldControls.append(goldAmount,
      themedButton("WITHDRAW GOLD", () => sendMerchantAction(panel, "bank", { operation: "withdraw", amount: Number(goldAmount.value) }), "primary"),
      themedButton("DEPOSIT GOLD", () => sendMerchantAction(panel, "bank", { operation: "deposit", amount: Number(goldAmount.value) })),
      themedButton("BANK NOW", () => sendMerchantAction(panel, "bank", { operation: "now" }), "primary"));
    body.append(goldControls, make("div", { class: "pi-muted", text: "Click a populated bank slot to queue that item for retrieval. The active merchant must be at the bank." }));
    const tabs = make("div", { class: "stor-banks" });
    tabsData.forEach((tab) => {
      const slots = bankTabSlots(tab);
      const used = Number.isFinite(Number(tab.used)) ? Number(tab.used) : slots.filter(Boolean).length;
      const sectionNode = make("section", { class: "pi-bank-tab" }, make("div", { class: "pi-section-title", text: (tab.name || "Items") + " · " + formatNumber(used) + "/" + formatNumber(slots.length) }));
      const grid = make("div", { class: "pi-bank-grid" });
      slots.forEach((item, index) => {
        const slot = make("button", { type: "button", class: "pi-bank-slot" + (item ? " has-item" : "") });
        if (!item) {
          slot.disabled = true;
          slot.title = `Empty slot ${index + 1}`;
          slot.setAttribute("aria-label", `Empty bank slot ${index + 1}`);
          grid.append(slot);
          return;
        }
        const record = isObject(item) ? item : { name: item };
        const catalogItem = gameCatalogItem(record.name);
        const visualSkin = record.skin || catalogItem?.skin || record.name;
        const quantity = record.quantity === undefined ? record.q : record.quantity;
        const level = record.upgradeLevel === undefined ? record.level : record.upgradeLevel;
        const label = safeText(record.name || "item") + (level ? " +" + level : "") + (Number(quantity) > 1 ? " ×" + quantity : "");
         slot.title = label;
         slot.setAttribute("aria-label", `Bank slot ${index + 1}: ${label}`);
         slot.addEventListener("click", () => sendMerchantAction(panel, "bank", { operation: "retrieve", pack: tab.name || "items" + (tab.index || 0), bankSlot: index }));
        slot.append(gameIcon(visualSkin, "pi-bank-slot-icon", record));
        if (level) slot.append(make("span", { class: "pi-bank-slot-level", text: "+" + level }));
        if (Number(quantity) > 1) slot.append(make("span", { class: "pi-bank-slot-quantity", text: String(quantity) }));
        grid.append(slot);
      });
      if (!grid.childElementCount) grid.append(make("span", { class: "pi-muted", text: "Empty" }));
      sectionNode.append(grid);
      tabs.append(sectionNode);
    });
    if (!tabs.childElementCount) tabs.append(make("div", { class: "pi-muted", text: "No bank snapshot has been published yet." }));
    const line = storageTripLine(panel), shelved = Boolean(storageRecord()?.characters?.length);
    goldControls.append(themedButton("LOGISTICS", () => open("logistics")));
    if (line) body.append(line);
    if (shelved) {
      const go = themedButton("BRING " + logistics.fetch.size + " TO THE BANK", () => { logistics.store.clear(); return storageGo(panel); }, "primary");
      go.disabled = !logistics.fetch.size;
      body.append(make("div", { class: "stor-sides" }, make("div", { class: "stor-left" }, make("div", { class: "stor-title", text: "Storage characters" }), go, storageShelf(panel)), make("div", { class: "stor-right" }, tabs)));
    } else body.append(tabs);
    body.append(sourceNote(bankPublisher?.key || bankSaved?.key || "CaracAL.Bank.v2", bankPublisher ? (bankPublisher.key.endsWith(".v2") ? "CaracAL.Bank.v2 publisher" : "CaracAL.Bank.v1 publisher") : "Saved MerchantBankUI bank snapshot"));
    content.append(body);
  }
  function renderLogs(content) { renderMerchantActivity(content); }
  function renderStorageEditor(content, panel) { const entries = visibleEntries(activeSnapshot); const body = make("div", { class: "pi-body" }); body.append(make("div", { class: "pi-headline", text: "Script Storage" }), make("div", { class: "pi-sub", text: "Advanced editor for project script records. Authentication and session records are intentionally hidden." })); const select = make("select", {}); entries.forEach((item) => select.append(make("option", { value: item.key, text: item.key }))); storageEditorKey = entries.some((item) => item.key === storageEditorKey) ? storageEditorKey : (entries[0]?.key || ""); select.value = storageEditorKey; const area = make("textarea", { style: { minHeight: "420px" } }); const load = () => { storageEditorKey = select.value; const item = entries.find((candidate) => candidate.key === storageEditorKey); area.value = item ? JSON.stringify(item.value, null, 2) : ""; }; select.addEventListener("change", load); body.append(make("label", { class: "pi-field full" }, make("span", { text: "Storage record" }), select), area); const save = themedButton("SAVE JSON", async () => { try { const value = JSON.parse(area.value); statusNode(panel, "Saving " + storageEditorKey + "..."); await writeEntries({ [storageEditorKey]: value }); settingsDirty = false; statusNode(panel, "Saved to shared CaracAL storage."); } catch (error) { statusNode(panel, error.message || "Invalid JSON.", true); } }, "primary"); const clear = themedButton("STOP ALL CLIENTS + CLEAR STORAGE", () => { void clearAllStorage(panel, clear); }, "danger"); clear.title = "Stop every configured CaracAL+ client, then clear all shared localStorage records"; body.append(footer(panel, save, clear, sourceNote(storageEditorKey))); content.append(body); load(); }
   /** Everything in a window that is scrolled down: its place among the children, how far, and in a long list the line on top. */
   function scrollPlaces(root) {
     const found = [], topOf = (node) => node.getBoundingClientRect().top;
     const look = (node, path) => {
       if (node.scrollTop > 0) {
         const list = [node, ...node.querySelectorAll("*")].find((part) => part.childElementCount > 40), edge = topOf(node);
         const index = list ? Array.from(list.children).findIndex((line) => line.getBoundingClientRect().bottom > edge) : -1;
         found.push({ path, top: node.scrollTop, count: list?.childElementCount, index, offset: index < 0 ? 0 : topOf(list.children[index]) - edge });
       }
       Array.from(node.children).forEach((child, place) => look(child, path.concat(place)));
     };
     look(root, []);
     return found;
   }
   /** Rows out of sight have only an estimated height, so a long list is put back by its line on top, and a second time once those rows are known. */
   function restoreScroll(root, places) {
     places.forEach(({ path, top, count, index, offset }) => {
       const node = path.reduce((parent, place) => parent?.children[place], root);
       if (!node) return;
       node.scrollTop = top;
       const list = index >= 0 && [node, ...node.querySelectorAll("*")].find((part) => part.childElementCount > 40);
       if (list && list.childElementCount === count) for (let turn = 0; turn < 2; turn++) node.scrollTop += list.children[index].getBoundingClientRect().top - node.getBoundingClientRect().top - offset;
     });
   }
   const gxTabs = (list, active, pick, dark = false) => make("div", { class: "gx-tabs" + (dark ? " dark" : ""), role: "tablist" }, ...list.map(([id, label]) => {
    const button = make("button", { type: "button", class: id === active ? "on" : "", role: "tab", text: label });
    button.setAttribute("aria-selected", String(id === active));
    button.addEventListener("click", () => { if (id !== active) pick(id); });
    return button;
  }));
  const gxPill = (text, tone = "") => make("span", { class: "gx-pill " + tone, text });
  const gxDot = (text, tone) => make("span", { class: "gx-pill " + tone }, make("i"), text);
  const gxButton = (text, run, kind = "") => { const button = make("button", { type: "button", class: "gx-btn " + kind, text }); button.addEventListener("click", run); return lockIfChanging(button, text, run); };
  const gxStat = (label, value, tone = "", detail = "", words = false) => make("div", { class: "gx-stat" }, make("span", { text: label }), make("strong", { class: tone + (words ? " text" : "") }, value), detail ? make("small", { text: detail }) : null);
  const gxLine = (...children) => make("div", { class: "gx-line" }, ...children);
  const gxBar = (share, color = "", kind = "") => { const fill = make("i"); fill.style.width = Math.max(0, Math.min(100, share || 0)) + "%"; if (color) fill.style.background = color; return make("div", { class: "gx-bar " + kind }, fill); };
  const gxSelect = (options, value, change, small = false) => { const select = make("select", { class: "gx-select" + (small ? " small" : "") }, ...options.map(([id, label]) => make("option", { value: id, text: label }))); select.value = value; select.addEventListener("change", () => change(select.value)); return lockIfChanging(select, "", change); };
  function gxSwitch(on, change, label = "", title = "") {
    const button = make("button", { type: "button", class: "gx-switch" + (on ? " on" : ""), role: "switch", title }, make("i"), label);
    button.setAttribute("aria-checked", String(Boolean(on)));
    if (!label) button.setAttribute("aria-label", title);
    button.addEventListener("click", () => change(!on));
    return lockIfChanging(button, "", change);
  }
  /** An item or monster in a square of its own. The game draws both at one size, so the picture is scaled. */
  function gxPicture(id, size = 34, { box = false, monster = false } = {}) {
    const item = monster ? null : gameCatalogItem(id), picture = monster ? gameIcon(trioGameData.bestiary.find((entry) => entry.id === id)?.skin || id) : gameIcon(item?.skin || id, "pi-catalog-icon", { name: id });
    picture.style.transform = `scale(${(size / (box ? 48 : 40)).toFixed(2)})`;
    return make("span", { class: "gx-pic" + (box ? " box" : ""), style: { width: size + "px", height: size + "px" } }, picture);
  }
  function gxAvatar(name, size = 42) {
    const box = make("span", { class: "gx-pic", style: { width: size + "px", height: size + "px" } }), avatar = window.caracalAvatar?.(name, size);
    box.append(avatar || name.slice(-3));
    return box;
  }
  function gxArea(points) {
    const space = "http://www.w3.org/2000/svg", svg = document.createElementNS(space, "svg"), add = (tag, attributes) => { const node = document.createElementNS(space, tag); Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value)); svg.append(node); };
    svg.setAttribute("class", "gx-area"); svg.setAttribute("viewBox", "0 0 600 92"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
    [2, 24, 46, 68, 90].forEach((y) => add("line", { class: "g", x1: 0, x2: 600, y1: y, y2: y }));
    if (points.length < 2) return svg;
    const from = points[0][0], span = points[points.length - 1][0] - from || 1, most = Math.max(1, ...points.map((point) => point[1])), line = points.map(([at, value]) => `${((at - from) / span * 600).toFixed(1)},${(88 - value / most * 78).toFixed(1)}`).join(" ");
    add("polygon", { class: "a", points: `0,90 ${line} 600,90` });
    add("polyline", { class: "l", points: line });
    return svg;
  }
  /** Puts the pills at the right end of a window's title line. */
  function gxSide(panel, ...pills) { panel.querySelector(".gx-side")?.replaceChildren(...pills.filter(Boolean)); }
  function gxTable(heads, rows, columns) {
    return make("div", { class: "gx-table", style: { gridTemplateColumns: columns } }, ...heads.map((head) => make("span", { class: "th", text: head })), ...rows.flat().map((cell) => cell?.nodeType ? cell : make("span", { text: safeText(cell) })));
  }
  const gxTab = {};
  const GX_WINDOWS = {
    "merchant-loot": ["", "Merchant Loot Policies", 1010, "min(86vh,820px)"], "merchant-upgrade": ["⚒️", "Merchant Upgrades & Compound Lab", 960, "min(86vh,800px)"], "merchant-stand": ["🛒", "Merchant Stand", 760, "min(84vh,760px)"],
    "trio-hunt": ["🎯", "Trio Hunt", 760, "min(86vh,760px)"],
    "merchant-ponty": ["", "Ponty — Auto-Buy & Server Sweep", 830, "min(86vh,780px)"], "merchant-anniversary": ["🎪", "Events", 900, "min(86vh,720px)"],
    "trio-combat": ["⚔️", "Combat & XP", 620], "trio-dungeons": ["", "Cave & Crypt Run", 770], "trio-bosses": ["📡", "Boss Radar & Server Hop", 770, "min(80vh,720px)"], "trio-gear": ["🛡️", "Gear & Loadout", 1060, "min(88vh,860px)"],
    "trio-map": ["🗺️", "World Map", 1060, "min(86vh,720px)"], "trio-ai": ["🧠", "Party AI", 580], "trio-timeline": ["🕒", "Session & Loot", 760, "min(80vh,720px)"],
    "trio-loot-feed": ["💎", "Loot Feed", 600, "min(80vh,720px)"], "trio-xp-planner": ["📈", "XP Planner", 700, "min(80vh,720px)"], "trio-quick": ["⚡", "Quick Actions", 600],
  };
  /** Gives a window the look of the new design: its icon and title, a place for pills, and its size. */
  function gxDress(panel, id) {
    const [icon, title, width, height] = GX_WINDOWS[id], head = panel.querySelector(".pi-head"), saved = parseJson(window.localStorage.getItem(layoutKeyOf(panel)) || "null");
    panel.classList.add("gx-window");
    head.querySelector(".pi-title").textContent = (icon ? icon + " " : "") + title;
    head.insertBefore(make("div", { class: "gx-side" }), head.lastElementChild);
    if (!Number.isFinite(saved?.width)) panel.style.width = `min(${width}px, calc(100vw - 30px))`;
    if (!Number.isFinite(saved?.height)) panel.style.height = height || "auto";
    Object.assign(panel.style, { maxHeight: "calc(100vh - max(12px, 7vh) - 12px)", minHeight: "0", minWidth: "min(390px, calc(100vw - 30px))" });
    if (!Number.isFinite(saved?.left)) Object.assign(panel.style, { right: "auto", left: Math.max(12, (window.innerWidth - Math.min(width, window.innerWidth - 30)) / 2) + "px", top: "max(12px, 7vh)" });
  }

  const savedRecord = (key) => parseJson(activeSnapshot?.entries?.[key]) || null;
  const compact = (value) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(Number(value) || 0);
  const ago = (at) => merchantDuration(Date.now() - at) + " ago";
  const clockText = (at) => new Date(at).toLocaleString([], { weekday: "short", hour: "2-digit", minute: "2-digit" });
  const itemTitle = (name) => gameCatalogItem(name)?.name || name;
  const monsterTitle = (type) => trioGameData.bestiary.find((monster) => monster.id === type)?.name || type;
  const VALUABLE_GOLD = 100000;
  const isValuable = (name) => (gameCatalogItem(name)?.value || 0) >= VALUABLE_GOLD || ["cryptkey", "tombkey", "frozenkey", "spiderkey"].includes(name);
  const SERVER_NAME = (region, id) => region + " " + id;

  const liveSamples = new Map();
  /** How fast a running total grows per second, measured over the last ten minutes that a window was open. Null until 20 seconds are known. */
  function liveRate(key, at, value) {
    let list = liveSamples.get(key);
    if (!list || list.length && value < list[list.length - 1][1]) liveSamples.set(key, list = []);
    if (Number.isFinite(at) && at > (list[list.length - 1]?.[0] || 0)) list.push([at, value]);
    while (list.length > 2 && at - list[0][0] > 600000) list.shift();
    const [from, to] = [list[0], list[list.length - 1]];
    return list.length > 1 && to[0] - from[0] >= 20000 ? (to[1] - from[1]) / (to[0] - from[0]) * 1000 : null;
  }
  /** What a character earned per hour in the last half hour of his saved history. */
  function recentPerHour(data, key, now = Date.now()) {
    const points = (data?.history?.[key] || []).map(trioStatsPoint).filter((point) => point && now - point[0] <= 1800000);
    const from = points[0], to = points[points.length - 1];
    return points.length > 1 && to[0] - from[0] >= 60000 ? Math.max(0, to[1] - from[1]) / (to[0] - from[0]) * 3600000 : null;
  }
  const panelButton = (text, run, kind) => gxButton(text === text.toUpperCase() ? text[0] + text.slice(1).toLowerCase() : text, run, kind === "primary" ? "go" : "");
  const panelCard = (title) => make("section", { class: "gx-card", style: { display: "grid", gap: "9px" } }, title ? make("div", { class: "gx-h", text: title }) : null);
  const panelTile = (label, value, detail) => gxStat(label, String(value), "", detail, String(value).length > 9);
  const panelTiles = (...tiles) => make("div", { class: "gx-stats" }, ...tiles);

  const CLASS_COLORS = { warrior: "#fb5a5a", ranger: "#1fdc7c", priest: "#26aef7", mage: "#b17bff", rogue: "#f5a53c" };
  const className = (ctype) => ctype ? ctype[0].toUpperCase() + ctype.slice(1) : "";
  /** The two parts of a window in the new design: what stays at the top, and what scrolls. */
  function gxFrame(content, ...top) {
    const main = make("div", { class: "gx-main" });
    if (top.length) content.append(make("div", { class: "gx-top" }, ...top));
    content.append(main);
    return main;
  }
  const gxPanelTabs = (panel, id, list) => gxTabs(list, gxTab[id] ||= list[0][0], (tab) => { gxTab[id] = tab; renderActive(panel); });

  const COMBAT_TABS = [["dps", "Live DPS"], ["xp", "XP & Gold"], ["planner", "XP Planner"], ["potions", "Potions"]];
  function renderCombatPanel(content, panel) {
    if (gxTab["trio-combat"] === "planner") {
      content.append(make("div", { class: "gx-top" }, gxPanelTabs(panel, "trio-combat", COMBAT_TABS)));
      renderXpPlanner(content, panel);
      return;
    }
    const records = new Map(), team = activeTrioTeam().map((member) => ({ ...member, data: trioStatsRecord(member.name), state: stateFor(member.name) })), limits = trioValues(stateFor(LEADER_NAME));
    team.forEach(({ data }) => Object.entries(isObject(data?.damage) ? data.damage : {}).forEach(([name, value]) => {
      const at = timestamp(data.updatedAt), damage = number(value.damage) + number(value.damageReturn) + number(value.reflect);
      if (at > (records.get(name)?.at || 0)) records.set(name, { at, damage, heal: number(value.heal), since: timestamp(value.since) });
    }));
    const rows = team.map((member) => {
      const record = records.get(member.name), seconds = record ? Math.max(1, (record.at - record.since) / 1000) : 1;
      const dps = record && liveRate(member.name + ":damage", record.at, record.damage), hps = record && liveRate(member.name + ":heal", record.at, record.heal);
      const xp = recentPerHour(member.data, "xp"), left = number(member.state.max_xp) - number(member.state.xp);
      return { ...member, live: dps !== null && dps !== undefined, dps: dps ?? (record ? record.damage / seconds : 0), hps: hps ?? (record ? record.heal / seconds : 0), xp, gold: recentPerHour(member.data, "gold"),
        kills: recentPerHour(member.data, "kills"), eta: xp > 0 && left > 0 ? left / xp * 3600000 : null, ctype: member.state.ctype || characterStateFor(member.name).ctype };
    });
    const sum = (key) => rows.reduce((total, row) => total + (row[key] || 0), 0), next = rows.filter((row) => row.eta).sort((a, b) => a.eta - b.eta)[0], tab = gxTab["trio-combat"] || "dps";
    const pots = (row) => [number(row.state.hpPotionCount), number(row.state.mpPotionCount)], supply = Math.min(100, ...rows.flatMap(pots).map((count) => count / Math.max(1, limits.potionTarget) * 100));
    const main = gxFrame(content, gxPanelTabs(panel, "trio-combat", COMBAT_TABS)), line = (row, pill, value, share, color, extra) => make("div", { style: { display: "flex", gap: "13px", alignItems: "center" } }, gxAvatar(row.name, 42),
      make("div", { style: { flex: "1", minWidth: "0" } }, make("div", { class: "gx-line", style: { marginBottom: "6px" } }, make("b", { text: `${className(row.ctype) || row.name} · Lv.${row.state.level || "?"}`, title: row.name }), pill, make("span", { class: "gx-grow" }), make("b", { text: value, style: { fontFamily: "ui-monospace,Consolas,monospace" } }), extra ? make("span", { class: "t-dim", text: extra }) : null), gxBar(share, color)));
    main.append(make("div", { class: "gx-stats" }, gxStat("Party DPS", formatNumber(Math.round(sum("dps"))) + " /s", "t-lime", rows.every((row) => row.live) ? "" : "average until a minute is measured"), gxStat("XP / Hour", compact(sum("xp")), "t-cyan", next ? `Lv.${number(next.state.level) + 1} in ${merchantDuration(next.eta)}` : ""), gxStat("Gold / Hour", compact(sum("gold")), "t-gold")));
    if (tab === "potions") {
      rows.forEach((row) => { const [hp, mp] = pots(row), low = Math.min(hp, mp); main.append(line(row, low <= limits.potionRestockAt ? gxPill("Restocking", "gold") : null, `${formatNumber(hp)} HP · ${formatNumber(mp)} MP`, low / Math.max(1, limits.potionTarget) * 100, low <= limits.potionRestockAt ? "#fbbf3b" : CLASS_COLORS[row.ctype])); });
      main.append(make("div", { class: "gx-label", text: `Restocked at ${formatNumber(limits.potionRestockAt)} up to ${formatNumber(limits.potionTarget)}. The bar shows the kind he has less of.` }));
    } else {
      const xp = tab === "xp", total = xp ? sum("xp") : sum("dps");
      rows.forEach((row) => main.append(line(row, xp ? gxPill(row.eta ? "next level in " + merchantDuration(row.eta) : "measuring") : row.ctype === "priest" ? make("span", { class: "t-dim", text: "HPS " + formatNumber(Math.round(row.hps)) }) : gxPill(row.ctype === "warrior" ? "Tanking" : "Damage"),
        xp ? `${compact(row.xp || 0)} XP · ${compact(row.gold || 0)} g` : formatNumber(Math.round(row.dps)) + " DPS", total ? (xp ? row.xp : row.dps) / total * 100 : 0, CLASS_COLORS[row.ctype], xp || !total ? "" : Math.round(row.dps / total * 100) + "%")));
      const graph = (key, title) => { const points = trioStatsRateSeries(team, key).slice(-60); main.append(make("div", {}, make("div", { class: "gx-label", style: { marginBottom: "6px" }, text: `${title} (last hour)${points.length ? " · now " + compact(points[points.length - 1][1]) : ""}` }), gxArea(points))); };
      graph("xp", "XP / hour trend");
      if (xp) graph("gold", "Gold / hour trend");
    }
    content.append(make("div", { class: "gx-foot", style: { fontFamily: "ui-monospace,Consolas,monospace" } }, make("span", {}, "Kills: ", make("b", { text: compact(Math.max(0, ...rows.map((row) => row.kills || 0))) + "/hr" }), " · Target: ", make("b", { text: monsterTitle(stateFor(LEADER_NAME).targetType || stateFor(LEADER_NAME).monsterMode || "") || "none" }), " · Potions: ", make("b", { text: Math.round(supply) + "%" })), make("span", { class: "gx-grow" }), gxButton("Graphs", () => openDashboard("trio-graphs"), "small")));
  }

  /** Pause or resume of the fighters, the same request as the buttons of the Controls window. */
  async function fightersControl(panel, action) {
    const names = activeTrioTeam().map((member) => member.name);
    if (action === "pause" && !window.confirm("Pause " + names.join(", ") + "? They stand still until you resume them.")) return;
    statusNode(panel, (action === "pause" ? "Pausing" : "Resuming") + " the fighters...");
    const failed = [];
    for (const name of names) {
      const response = await fetch("/pi-control/" + action + "/" + encodeURIComponent(name), { method: "POST", cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } }).catch(() => null);
      const payload = await response?.json().catch(() => ({}));
      if (!response?.ok || !payload?.ok) failed.push(name + ": " + (payload?.error || "no answer"));
    }
    statusNode(panel, failed.length ? failed.join(" · ") : action === "pause" ? "The fighters are paused." : "The fighters are running.", failed.length > 0);
  }
  function regroupButton(panel) {
    const button = panelButton(playingPlan() === "wolf" ? "RETURN TO TOWN" : "REGROUP IN TOWN", () => { if (window.confirm(playingPlan() === "wolf" ? "Return the Lone Wolf to town and resume hunting?" : "Call the team back to town and resume hunting?")) void sendTrioControl(panel, "regroup", {}); });
    button.title = "Return the active fighters to town before continuing the hunt";
    return button;
  }

  const caveClockText = (ms) => { const seconds = Math.max(0, Math.round(ms / 1000)); return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0"); };
  function renderDungeonPanel(content, panel) {
    const run = savedRecord("cstore_droid_trio_cave_v1"), visit = savedRecord("cstore_droid_trio_cave_visit_v1"), history = (savedRecord("cstore_droid_trio_cave_history_v1") || []).slice().sort((a, b) => b.at - a.at), inside = isObject(run) && isObject(run.status) && number(run.status.ends) > Date.now() ? run.status : null;
    const team = activeTrioTeam().map((member) => stateFor(member.name)), health = team.map((state) => number(state.hp) / number(state.max_hp, 1) * 100).filter((value) => value > 0), hp = health.length ? Math.round(Math.min(...health)) + "%" : "—", tab = gxTab["trio-dungeons"] || "bosses";
    const lead = stateFor(LEADER_NAME), dungeons = Object.entries(DUNGEON_KEY_BY_LABEL), current = dungeons.find(([, dungeon]) => dungeon.map === lead.map), keys = dungeons.reduce((sum, [, dungeon]) => sum + dungeonKeyCounts(dungeon.keyItem).total, 0), left = current ? dungeonActiveTimerMs(current[1].map) : 0;
    gxSide(panel, inside ? gxPill("ACTIVE · " + caveClockText(inside.ends - Date.now()), "green") : current ? gxPill("ACTIVE" + (left ? " · " + caveClockText(left) : ""), "green") : isObject(run) ? gxPill("GATHERING", "gold") : gxPill("NOT INSIDE"));
    const main = gxFrame(content, gxPanelTabs(panel, "trio-dungeons", [["bosses", "Bosses"], ["keys", "Keys & Loot"], ["route", "Route"]]));
    const place = inside ? `Cave, floor ${number(inside.floor) + 1} of 3` : current ? current[0] : "none";
    main.append(make("div", { class: "gx-strip" }, "Instance: ", make("b", { text: place }), " · Keys left: ", make("b", { text: String(keys) }), " · Party HP: ", make("b", { text: hp }), inside ? [" · Amber: ", make("b", { text: String(inside.amber || 0) })] : null));
    const row = (picture, name, note, pill, state = "", bar = null) => make("div", { class: "gx-item " + state }, picture, make("div", { style: { minWidth: "0" } }, make("div", { class: "name", text: name }), note ? make("small", { text: note }) : null), pill, bar ? make("div", { style: { gridColumn: "2 / 4" } }, bar) : null);
    if (tab === "keys") {
      dungeons.forEach(([label, dungeon]) => { const counts = dungeonKeyCounts(dungeon.keyItem), open = dungeonActiveTimerMs(dungeon.map); main.append(row(gxPicture(dungeon.keyItem, 36), label, counts.locations.join(", ") || "no key yet", gxLine(open ? gxPill("OPEN · " + caveClockText(open), "green") : null, gxPill(counts.total + (counts.total === 1 ? " key" : " keys"), counts.total ? "gold" : "")), counts.total || open ? "" : "off")); });
      main.append(make("div", { class: "gx-label", text: `Cave of Many Dreams: ${history.length} runs saved${history.length ? `, ${Math.round(history.reduce((sum, item) => sum + number(item.minutes), 0) / history.length)} minutes on average, ${history.reduce((sum, item) => sum + number(item.deaths), 0)} deaths` : ""}.` }));
      history.slice(0, 6).forEach((item) => main.append(row(gxPicture("cave_amber", 36), clockText(item.at), Object.entries(item.items || {}).filter(([name]) => name !== "cave_amber").map(([name, count]) => count + " " + itemTitle(name)).join(", ") || "no items", gxLine(gxPill(`${item.amber || 0} amber`, "gold"), gxPill(`${item.minutes} min`)))));
    } else if (tab === "route") {
      const map = inside && window.caracalCaveMap?.(inside, run.run);
      if (map) { Object.assign(map.style, { width: "100%", borderRadius: "10px", border: "1px solid var(--gx-line)", background: "var(--gx-bg)" }); main.append(map, make("div", { class: "gx-label", text: inside.doing || "" })); }
      else main.append(make("div", { class: "gx-card" }, make("div", { text: current ? `${lead.map} · Warrior at ${Math.round(number(lead.x))}, ${Math.round(number(lead.y))}` : "The Trio is not in a dungeon right now." }), make("div", { class: "gx-label", text: visit?.resets ? `The daily cave ${visit.available ? "is open" : "is done"}, it renews ${clockText(visit.resets)}.` : "" })), gxLine(gxButton("World map", () => openDashboard("trio-map"))));
    } else if (inside) {
      const rooms = inside.rooms || [], next = rooms.find((room) => !room.done && room.id !== inside.goal);
      rooms.forEach((room, index) => { const now = !room.done && room.id === inside.goal; main.append(row(make("span", { class: "gx-pic box", style: { width: "36px", height: "36px", fontSize: "15px" }, text: room.required ? "💀" : "🕯️" }), `${index + 1}: ${room.name}`, now ? inside.doing : "", room.done ? gxPill("DEFEATED", "green") : now ? gxPill("FIGHTING", "full") : room.skipped ? gxPill("SKIPPED") : gxPill(room === next ? "QUEUED · Next" : "QUEUED"), now ? "now" : room.skipped ? "off" : "")); });
      if (!rooms.length) main.append(make("div", { class: "gx-label", text: inside.doing || "Entering the cave." }));
    } else {
      const ticked = isObject(lead.interruptBossTypes) ? lead.interruptBossTypes : {}, groups = (trioGameData.bossTiers || []).flatMap((tier) => tier.groups || []);
      groups.sort((a, b) => Number(b.label === current?.[0]) - Number(a.label === current?.[0])).forEach((group) => {
        const dungeon = DUNGEON_KEY_BY_LABEL[group.label], ready = !dungeon || group.label === current?.[0] || dungeonKeyCounts(dungeon.keyItem).total > 0;
        main.append(make("div", { class: "gx-label", style: { textTransform: "uppercase", marginTop: "4px" }, text: group.label }));
        (group.bosses || []).forEach((boss) => {
          const type = boss.type || boss.types?.[0], now = lead.targetType === type, part = now && number(lead.targetHp) ? number(lead.targetHp) / number(lead.targetMaxHp, trioGameData.bestiary.find((monster) => monster.id === type)?.hp || 1) * 100 : 0;
          main.append(row(gxPicture(type, 40, { monster: true }), boss.label || monsterTitle(type), "", now ? gxPill("FIGHTING" + (part ? ` · ${Math.round(part)}% HP` : ""), "full") : !ready ? gxPill("NO KEY") : ticked[type] ? gxPill("QUEUED", "blue") : gxPill("NOT TICKED"), now ? "now" : ready && ticked[type] ? "" : "off", part ? gxBar(part, "#f4443e") : null));
        });
      });
      main.append(make("div", { class: "gx-label", text: "Bosses are ticked in Trio Hunt. The daily cave starts by itself after the held hunts." }));
    }
    const paused = team.some((state) => state.scriptPaused || state.paused), retreat = gxButton("🌀 Retreat to Town", () => { if (window.confirm(playingPlan() === "wolf" ? "Return the Lone Wolf to town and resume hunting?" : "Call the team back to town and resume hunting?")) void sendTrioControl(panel, "regroup", {}); });
    retreat.disabled = Boolean(inside);
    retreat.title = inside ? "Leaving would end today's cave run" : "All three go to town, wait for each other and go on together";
    content.append(make("div", { class: "gx-foot", style: { display: "block" } }, make("div", { class: "gx-actions" }, gxButton("⏸️ Pause Pull", () => fightersControl(panel, "pause")), gxButton("▶️ Resume", () => fightersControl(panel, "resume"), paused ? "go" : ""), retreat, gxButton("🕳️ Cave Guide", () => window.caracalCaveGuide?.(dashboardWindowZIndex)))));
  }

  const bossRadar = { at: 0, asked: 0, players: 0, bosses: [], error: "" };
  const BOSS_WATCH_KEY = "caracal-boss-watch", BOSS_RULES_KEY = "caracal-boss-rules", bossId = (boss) => boss.type + "@" + SERVER_NAME(boss.region, boss.id);
  const bossWatched = () => parseJson(window.localStorage.getItem(BOSS_WATCH_KEY) || "[]") || [];
  const bossRules = () => ({ mine: false, pvp: false, fresh: false, least: 0, ...(parseJson(window.localStorage.getItem(BOSS_RULES_KEY) || "{}") || {}) });
  async function fetchBossRadar() {
    const response = await fetch("/pi-monitor/spectator/snapshot?bosses=1", { cache: "no-store" }), payload = await response.json();
    if (!response.ok || !Array.isArray(payload.bosses)) throw new Error(payload.error || "No answer");
    Object.assign(bossRadar, { at: payload.at, bosses: payload.bosses, error: "" });
    const watched = bossWatched(), here = watched.filter((id) => payload.bosses.some((boss) => boss.live && bossId(boss) === id));
    if (!here.length) return;
    window.localStorage.setItem(BOSS_WATCH_KEY, JSON.stringify(watched.filter((id) => !here.includes(id))));
    here.forEach((id) => window.caracalAlert?.(monsterTitle(id.split("@")[0]) + " is alive on " + id.split("@")[1]));
  }
  window.setInterval(() => { if (bossWatched().length && Date.now() - bossRadar.asked > 55000) { bossRadar.asked = Date.now(); fetchBossRadar().catch(() => { }); } }, 15000);
  function readBossRadar(panel) {
    if (Date.now() - bossRadar.asked < 55000) return;
    bossRadar.asked = Date.now();
    fetchBossRadar().catch((error) => { bossRadar.error = error.message; }).then(() => { if (panel.isConnected) renderActive(panel); });
  }
  function renderBossPanel(content, panel) {
    readBossRadar(panel);
    const leader = stateFor(LEADER_NAME), here = SERVER_NAME(leader.serverRegion, leader.serverId), ticked = isObject(leader.interruptBossTypes) ? leader.interruptBossTypes : {}, rules = bossRules(), tab = gxTab["trio-bosses"] || "live", watched = bossWatched();
    const setRules = (change) => { window.localStorage.setItem(BOSS_RULES_KEY, JSON.stringify({ ...rules, ...change })); renderActive(panel); }, share = (boss) => { const full = trioGameData.bestiary.find((monster) => monster.id === boss.type)?.hp || 0; return boss.hp && full && boss.level === 1 ? Math.min(100, Math.ceil(boss.hp / full * 100)) : null; };
    gxSide(panel, gxDot(bossRadar.error ? "Auto-Scan: no answer" : "Auto-Scan: ON", bossRadar.error ? "red" : "green"));
    const main = gxFrame(content, gxPanelTabs(panel, "trio-bosses", [["live", "Live Bosses"], ["timers", "Spawn Timers"], ["rules", "Hop Rules"]]));
    if (bossRadar.error) main.append(make("div", { class: "gx-strip t-red", text: bossRadar.error }));
    const trip = savedRecord("cstore_droid_trio_grinch_trip_v1"), hops = trioValues(leader).grinchHop && ticked.grinch, grinches = bossRadar.bosses.filter((boss) => boss.type === "grinch" && (boss.id !== "PVP" || trioValues(leader).bossPvpServers));
    if (grinches.length && (hops || trip?.region)) {
      const there = trip?.region && trip.until > Date.now() && SERVER_NAME(trip.region, trip.id), next = grinches.filter((boss) => !boss.live && boss.respawn > Date.now()).sort((a, b) => a.respawn - b.respawn)[0];
      main.append(make("div", { class: "gx-strip" }, "Grinch: ", make("b", { text: there ? there === here ? "the Trio is on " + there + " for him" : "the Trio is on its way to " + there : "the Trio hops by itself" }), next ? ` · next on ${SERVER_NAME(next.region, next.id)} at ${clockText(next.respawn)}` : ""));
    }
    const players = (boss) => (Array.isArray(merchantLiveState?.servers) ? merchantLiveState.servers : []).find((server) => server.region === boss.region && server.id === boss.id)?.players;
    const shown = bossRadar.bosses.filter((boss) => (!rules.mine || ticked[boss.type]) && (!rules.pvp || boss.id !== "PVP") && (!rules.fresh || !boss.engaged) && (!boss.live || share(boss) === null || share(boss) >= rules.least)), rank = (boss) => SERVER_NAME(boss.region, boss.id) === here ? 0 : 1;
    const card = (boss) => {
      const server = SERVER_NAME(boss.region, boss.id), percent = share(boss), wait = number(boss.respawn) - Date.now(), on = watched.includes(bossId(boss));
      const state = boss.live ? gxPill(`LIVE${percent === null ? boss.hp ? " · " + compact(boss.hp) + " HP" : "" : ` · ${percent}% HP`}`, "sq green") : wait > 0 ? gxPill("SPAWNS IN " + (wait < 3600000 ? caveClockText(wait) : merchantDuration(wait)), "sq gold") : gxPill("DUE NOW", "sq gold"), count = players(boss);
      const notes = boss.live ? [Number.isFinite(count) ? count + " players" : "", boss.level > 1 ? "level " + boss.level : "", boss.engaged ? "in a fight" : "", boss.map || ""] : [clockText(boss.respawn)];
      let button;
      if (!boss.live) {
        button = gxButton(on ? "Notifying" : "Notify", () => { window.localStorage.setItem(BOSS_WATCH_KEY, JSON.stringify(on ? watched.filter((id) => id !== bossId(boss)) : [...watched, bossId(boss)])); renderActive(panel); }, on ? "go" : "");
        button.title = "A message on this page when it is reported alive";
      } else if (server === here) { button = gxButton("Here", () => { }); button.disabled = true; button.title = "The Trio goes to the bosses ticked in Trio Hunt by itself"; }
      else if (boss.id === "PVP" && !trioValues(leader).bossPvpServers) { button = gxButton("PvP", () => { }); button.disabled = true; button.title = "PvP servers are switched off in the settings of this window"; }
      else button = gxButton("Hop Trio", () => { if (window.confirm("Move the Trio and the Merchant to " + server + " for " + monsterTitle(boss.type) + "?")) void sendMerchantAction(panel, "server", { region: boss.region, id: boss.id }); }, "go");
      button.style.minWidth = "98px";
      return make("div", { class: "gx-item" }, gxPicture(boss.type, 54, { box: true, monster: true }), make("div", { style: { minWidth: "0" } }, make("div", { class: "gx-line" }, make("span", { class: "name" + (ticked[boss.type] ? " t-lime" : ""), title: ticked[boss.type] ? "Ticked in Trio Hunt" : "", style: { fontSize: "17px" }, text: monsterTitle(boss.type) }), gxPill(server, "sq"), state, make("span", { class: "gx-grow" }), make("span", { class: "t-dim", text: notes.filter(Boolean).join(" · ") })),
        boss.live && percent !== null ? make("div", { style: { marginTop: "8px" } }, gxBar(percent, "#45c96f", "boss")) : null), button);
    };
    const live = shown.filter((boss) => boss.live).sort((a, b) => rank(a) - rank(b) || Number(Boolean(ticked[b.type])) - Number(Boolean(ticked[a.type])) || monsterTitle(a.type).localeCompare(monsterTitle(b.type))), coming = shown.filter((boss) => !boss.live).sort((a, b) => a.respawn - b.respawn);
    if (tab === "live") main.append(...(live.length ? live.map(card) : [make("div", { class: "gx-label", text: bossRadar.at ? "None was reported in the last ten minutes." : "Asking the radar..." })]), ...coming.slice(0, Math.max(0, 6 - live.length)).map(card));
    else if (tab === "timers") main.append(...(coming.length ? coming.slice(0, 30).map(card) : [make("div", { class: "gx-label", text: "No respawn times known." })]), gxLine(gxButton("Timers & calendar", () => window.caracalBossTimers?.())));
    else {
      const rule = (label, note, control) => make("div", { class: "gx-item", style: { gridTemplateColumns: "minmax(0,1fr) auto" } }, make("div", {}, make("div", { class: "name", text: label }), make("small", { text: note })), control), toggle = (key, label, note) => rule(label, note, gxSwitch(rules[key], (on) => setRules({ [key]: on }), "", label));
      main.append(rule("Hop for the Grinch by itself", "The Trio goes wherever he is alive and comes home afterwards. Needs Grinch ticked in Trio Hunt.", gxSwitch(Boolean(trioValues(leader).grinchHop), (on) => void sendTrioControl(panel, "options", { options: { ...trioSharedValues(), grinchHop: on } }), "", "Hop for the Grinch by itself")), rule("Bosses on PvP servers too", "Other players can kill the Trio there. Off: nobody hops to a PvP server for a boss.", gxSwitch(Boolean(trioValues(leader).bossPvpServers), (on) => void sendTrioControl(panel, "options", { options: { ...trioSharedValues(), bossPvpServers: on } }), "", "Bosses on PvP servers too")), toggle("mine", "Only my bosses", "Shows the ones ticked in Trio Hunt"), toggle("pvp", "Hide PvP servers", "Takes them out of this list"), toggle("fresh", "Hide bosses in a fight", "Others are already on them"),
        rule("Least health", "Hides bosses that are nearly dead when you would arrive", gxSelect([[0, "any"], [25, "25%"], [50, "50%"], [75, "75%"]], rules.least, (least) => setRules({ least: Number(least) }), true)), make("div", { class: "gx-label", text: "Every other hop needs your click. Reports come from other players' scripts through ALData; bosses nobody saw are missing." }));
    }
    content.append(make("div", { class: "gx-foot" }, make("span", {}, "Current Server: ", make("b", { text: here }), bossRadar.at ? " · read " + ago(bossRadar.at) : "", " · Only my bosses"), make("span", { class: "gx-grow" }), gxSwitch(rules.mine, (mine) => setRules({ mine }), "", "Only bosses ticked in Trio Hunt")));
  }

  const GEAR_SLOTS = ["mainhand", "offhand", "helmet", "chest", "pants", "shoes", "gloves", "cape", "belt", "amulet", "ring1", "ring2", "earring1", "earring2", "orb"];
  const GEAR_SLOT_NAMES = { mainhand: "Main hand", offhand: "Offhand", helmet: "Helmet", chest: "Chest", pants: "Pants", shoes: "Shoes", gloves: "Gloves", cape: "Cape", belt: "Belt", amulet: "Amulet", ring1: "Ring", ring2: "Ring", earring1: "Earring", earring2: "Earring", orb: "Orb" };
  const GEAR_KINDS = { weapons: ["mainhand", "offhand"], armor: ["helmet", "chest", "pants", "shoes", "gloves", "cape"], jewelry: ["belt", "amulet", "ring1", "ring2", "earring1", "earring2", "orb"] };
  const GEAR_TIER_SLOTS = ["earring1", "helmet", "earring2", "amulet", "mainhand", "chest", "offhand", "cape", "ring1", "pants", "ring2", "orb", "belt", "shoes", "gloves", "elixir"];
  const gearView = { kind: "all", gaps: false, tier: 1 };
  const gearLevelColor = (level) => level >= 8 ? "#f5b83d" : level >= 6 ? "#b06cff" : level === 5 ? "#4b93ff" : level === 4 ? "#22d3c5" : level >= 2 ? "#3ed47c" : "#8b93a8";
  /** What the Gear Tiers guide wants in a slot when less is worn there: another item, or the same one at a lower level. Null when all is well. */
  function gearTierGap(ctype, slot, item) {
    const wanted = gearTierItem(GEAR_TIER_GUIDE[ctype]?.tiers[gearView.tier][0].split(" ")[GEAR_TIER_SLOTS.indexOf(slot)] || "-");
    const twin = /\d$/.test(slot) ? gearTierItem(GEAR_TIER_GUIDE[ctype]?.tiers[gearView.tier][0].split(" ")[GEAR_TIER_SLOTS.indexOf(slot.replace(/\d$/, (digit) => digit === "1" ? "2" : "1"))] || "-") : null;
    if (!wanted || [wanted, twin].some((goal) => goal && item?.name === goal.name && number(item.level) >= number(goal.level))) return null;
    return wanted;
  }
  function gearColumn(name, slots) {
    const state = characterStateFor(name), own = stateFor(name), ctype = state.ctype || own.ctype || "", stats = { ...own, ...(state.max_hp ? { max_hp: state.max_hp } : {}) };
    const fact = (label, value, title) => make("span", { title }, label + " ", make("b", { text: value }));
    const figure = (key, digits = 0) => Number.isFinite(Number(stats[key])) && stats[key] !== null ? Number(stats[key]) >= 10000 ? compact(stats[key]) : formatNumber(Number(Number(stats[key]).toFixed(digits))) : "—";
    const column = make("section", { class: "gl-col", style: { "--c": CLASS_COLORS[ctype] || "#e0b341" } }, make("div", { class: "gl-who" }, gxAvatar(name, 40), make("div", {}, make("strong", { text: name, title: name }), make("small", { text: (className(ctype) || "Character") + (state.level || own.level ? " · Lv." + (state.level || own.level) : "") }))),
      make("div", { class: "gl-facts", title: "Range " + figure("range") + " · Magic damage per hit and speed of attacks count every bonus he has now" }, fact("HP", figure("max_hp"), "Health"), fact("ATK", figure("attack"), "Attack"), fact("SPD", figure("frequency", 2), "Attacks per second"), fact("ARM", figure("armor"), "Armor"), fact("RES", figure("resistance"), "Resistance"), fact("CRIT", figure("crit", 1).replace(/\d$/, "$&%"), "Chance of a critical hit")));
    column.style.setProperty("--c", CLASS_COLORS[ctype] || "#e0b341");
    slots.forEach((slot) => {
      const item = state.equipment?.[slot] || own.equipment?.[slot], goal = gearView.gaps ? gearTierGap(ctype, slot, item) : null, wish = goal ? make("small", { text: "▲ " + itemTitle(goal.name) + (goal.level ? " +" + goal.level : "") }) : null;
      if (!item?.name) { column.append(make("div", { class: "gl-slot none" + (goal ? " gap" : "") }, make("span"), make("span", { text: GEAR_SLOT_NAMES[slot] + ": —" }), null, null, wish)); return; }
      const stat = item.stat_type || item.metadata?.stat_type, level = number(item.level), plus = level ? make("span", { class: "gl-plus", text: "+" + level }) : null;
      plus?.style.setProperty("--c", gearLevelColor(level));
      column.append(make("div", { class: "gl-slot" + (goal ? " gap" : ""), title: GEAR_SLOT_NAMES[slot] + ": " + itemTitle(item.name) + (level ? " +" + level : "") }, gxPicture(item.name, 26), make("span", { text: itemTitle(item.name) }), stat ? make("span", { class: "gl-stat", text: stat }) : make("span"), plus || make("span"), wish));
    });
    return column;
  }
  function renderGearPanel(content, panel) {
    const team = [...activeTrioTeam().map((member) => member.name), MERCHANT_NAME], slots = gearView.kind === "all" ? GEAR_SLOTS : GEAR_KINDS[gearView.kind];
    gxSide(panel, gxChips([["all", "All Slots"], ["weapons", "Weapons"], ["armor", "Armor"], ["jewelry", "Jewelry"]], gearView.kind, (kind) => { gearView.kind = kind; renderActive(panel); }),
      gxSwitch(gearView.gaps, (on) => { gearView.gaps = on; renderActive(panel); }, "Highlight Tier Gaps", "Marks what is below the Gear Tiers guide"),
      gearView.gaps ? gxSelect([[0, "Early"], [1, "Mid"], [2, "Endgame"]], gearView.tier, (tier) => { gearView.tier = Number(tier); renderActive(panel); }, true) : null);
    const classId = (name) => { const ctype = characterStateFor(name).ctype || stateFor(name).ctype; return ["warrior", "priest", "ranger", "rogue", "mage"].includes(ctype) ? ["trio-" + ctype + "-options", className(ctype)] : null; };
    content.append(make("div", { class: "gx-main" }, make("div", { class: "gl-cols" }, ...team.map((name) => gearColumn(name, slots)))), make("div", { class: "gx-foot" },
      ...team.map(classId).filter(Boolean).map(([id, label]) => gxButton(label + " Options", () => openDashboard(id))), make("span", { class: "gx-grow" }),
      gxButton("Gear Tiers", () => switchTab(panel, "gear-tiers")), gxButton("Upgrades", () => openDashboard("merchant-upgrade")), gxButton("Deliver Gear", () => openDashboard("merchant-deliver"), "go")));
  }

  const worldMap = { chosen: "", data: new Map(), tiles: new Map(), scene: null, sceneKey: "", zoom: 1, center: null, shown: "", frame: null, sceneFrame: null, settle: 0, touched: false, layers: { spawns: true, paths: true, bosses: true, ...(parseJson(window.localStorage.getItem("caracal-world-map-layers") || "null") || {}) } };
  function readWorldMap(name, redraw) {
    if (worldMap.data.has(name)) return worldMap.data.get(name);
    worldMap.data.set(name, null);
    fetch("/pi-game-data/maps/" + encodeURIComponent(name), { cache: "no-store", credentials: "same-origin" }).then((response) => response.ok ? response.json() : { missing: true }).catch(() => ({ missing: true }))
      .then((data) => { worldMap.data.set(name, data); redraw(); });
    return null;
  }
  function worldMapTiles(file, redraw) {
    const url = SPRITE_ORIGIN + (file.startsWith("/") ? file : "/" + file);
    if (!worldMap.tiles.has(url)) {
      const image = new Image();
      image.onload = redraw;
      image.src = url;
      worldMap.tiles.set(url, image);
    }
    const image = worldMap.tiles.get(url);
    return image.complete && image.naturalWidth ? image : null;
  }
  /** The ground of a map on a canvas of its own, drawn once and again when another tile picture has arrived. */
  function worldMapScene(name, data, info, project, scale, width, height, redraw) {
    const sheets = Object.fromEntries([...new Set(info.tiles.map((tile) => tile?.[0]).filter(Boolean))].map((set) => [set, data.tilesets?.[set]?.file ? worldMapTiles(data.tilesets[set].file, redraw) : null]));
    const key = [name, width, height, scale, ...project(0, 0), Object.values(sheets).filter(Boolean).length].join();
    if (worldMap.sceneKey === key) return worldMap.scene;
    const scene = document.createElement("canvas"), pen = scene.getContext("2d");
    Object.assign(scene, { width, height });
    pen.imageSmoothingEnabled = false;
    pen.fillStyle = "#22352d";
    pen.fillRect(...project(info.minX, info.minY), (info.maxX - info.minX) * scale, (info.maxY - info.minY) * scale);
    const put = (index, x, y) => {
      const tile = info.tiles[index], sheet = tile && sheets[tile[0]], [left, top] = project(x, y);
      if (sheet && left < width && top < height && left + tile[3] * scale > 0 && top + (tile[4] || tile[3]) * scale > 0) pen.drawImage(sheet, tile[1], tile[2], tile[3], tile[4] || tile[3], left, top, tile[3] * scale + 0.6, (tile[4] || tile[3]) * scale + 0.6);
    };
    const ground = info.tiles[info.defaultTile];
    if (ground && sheets[ground[0]]) for (let x = info.minX; x < info.maxX; x += ground[3]) for (let y = info.minY; y < info.maxY; y += ground[4] || ground[3]) put(info.defaultTile, x, y);
    info.placements.forEach((place) => {
      const tile = info.tiles[place[0]];
      if (!tile) return;
      for (let x = place[1]; x <= (place[3] ?? place[1]); x += tile[3]) for (let y = place[2]; y <= (place[4] ?? place[2]); y += tile[4] || tile[3]) put(place[0], x, y);
    });
    worldMap.sceneKey = key;
    return worldMap.scene = scene;
  }
  const WORLD_MAP_CLOSEST = 4;
  /** How large the map is drawn and which spot is in the middle, kept so that no more than needed lies outside the map. */
  function worldMapFrame(info, width, height, zoom, center) {
    const fit = Math.min(width / (info.maxX - info.minX), height / (info.maxY - info.minY)), scale = Math.max(fit, Math.min(Math.max(fit, WORLD_MAP_CLOSEST), fit * zoom));
    const keep = (value, low, high, half) => high - low <= half * 2 ? (low + high) / 2 : Math.max(low + half, Math.min(high - half, value ?? (low + high) / 2));
    return { fit, scale, x: keep(center?.x, info.minX, info.maxX, width / scale / 2), y: keep(center?.y, info.minY, info.maxY, height / scale / 2) };
  }
  /** While the map moves, the last picture is only shifted and stretched; the ground is drawn sharp again once it rests. */
  function worldMapMove(redraw) {
    window.clearTimeout(worldMap.settle);
    worldMap.settle = window.setTimeout(() => { worldMap.settle = 0; redraw(); }, 140);
    redraw();
  }
  /** Zooms by a factor. The spot under the pointer stays where it is; without one, or while the Warrior is followed, the middle does. */
  function worldMapZoom(canvas, factor, pointer, redraw) {
    const before = worldMap.frame;
    if (!before) return;
    const scale = Math.max(before.fit, Math.min(Math.max(before.fit, WORLD_MAP_CLOSEST), before.scale * factor));
    worldMap.zoom = scale / before.fit;
    worldMap.touched = true;
    if (pointer && (worldMap.center || worldMap.chosen)) worldMap.center = { x: before.x + (pointer.x - canvas.width / 2) * (1 / before.scale - 1 / scale), y: before.y + (pointer.y - canvas.height / 2) * (1 / before.scale - 1 / scale) };
    if (worldMap.zoom === 1) worldMap.center = null;
    worldMapMove(redraw);
  }
  /** Mouse wheel and dragging. The window puts the canvas in again every few seconds, so a drag listens on the page. */
  function worldMapControls(canvas, redraw) {
    const spot = (event) => { const box = canvas.getBoundingClientRect(); return { x: (event.clientX - box.left) / box.width * canvas.width, y: (event.clientY - box.top) / box.height * canvas.height }; };
    Object.assign(canvas.style, { cursor: "grab", touchAction: "none" });
    canvas.addEventListener("wheel", (event) => { event.preventDefault(); worldMapZoom(canvas, Math.exp(-Math.max(-150, Math.min(150, event.deltaY * (event.deltaMode ? 30 : 1))) * 0.002), spot(event), redraw); }, { passive: false });
    canvas.addEventListener("pointermove", (event) => {
      const at = worldMap.frame, to = spot(event), line = canvas.parentElement?.querySelector(".wm-float.bl b");
      if (at && line) line.textContent = worldMap.shown + " (" + Math.round(at.x + (to.x - canvas.width / 2) / at.scale) + ", " + Math.round(at.y + (to.y - canvas.height / 2) / at.scale) + ")";
    });
    canvas.addEventListener("dblclick", (event) => worldMapZoom(canvas, 2, spot(event), redraw));
    canvas.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || !worldMap.frame || worldMap.zoom === 1) return;
      event.preventDefault();
      const from = spot(event), start = worldMap.frame;
      const move = (next) => { const to = spot(next); worldMap.center = { x: start.x - (to.x - from.x) / start.scale, y: start.y - (to.y - from.y) / start.scale }; worldMapMove(redraw); };
      const end = () => { window.removeEventListener("pointermove", move); canvas.style.cursor = "grab"; };
      canvas.style.cursor = "grabbing";
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end, { once: true });
      window.addEventListener("pointercancel", end, { once: true });
    });
  }
  const WORLD_MAP_COLORS = ["#ff6b6b", "#ff7ac6", "#4ade80", "#ffd23f", "#c58cff"];
  const isWorldBoss = (type) => { const monster = trioGameData.bestiary.find((entry) => entry.id === type), own = monster?.definition || monster || {}; return Boolean(own.cooperative || number(own.hp ?? monster?.hp) >= 80000 && number(own.attack) > 0 && (own.announce || own.special || number(own.respawn) < 0 || number(own.respawn) >= 600)); };
  function drawWorldMap(canvas, name, people, redraw) {
    const shown = canvas.getBoundingClientRect(), unit = (window.devicePixelRatio || 1) * (shown.width / (canvas.offsetWidth || shown.width || 1) || 1), wide = Math.max(320, Math.round(shown.width * (window.devicePixelRatio || 1))), high = Math.max(200, Math.round(shown.height * (window.devicePixelRatio || 1)));
    if (canvas.width !== wide || canvas.height !== high) Object.assign(canvas, { width: wide, height: high });
    const pen = canvas.getContext("2d"), data = readWorldMap(name, redraw), info = mapGeometryBounds(data?.geometry), font = (size, weight = 600) => { pen.font = `${weight} ${size * unit}px "Segoe UI",system-ui,sans-serif`; };
    pen.fillStyle = "#0b1116";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    font(13);
    if (!info) { pen.fillStyle = "#8b90a8"; pen.fillText(data ? "No drawing for " + name + ". Inside the daily cave, open the Cave Guide." : "Loading " + name + "...", 16 * unit, 70 * unit); return; }
    if (worldMap.shown !== name) {
      Object.assign(worldMap, { shown: name, center: null });
      const spans = [canvas.width / (info.maxX - info.minX), canvas.height / (info.maxY - info.minY)];
      if (!worldMap.touched) worldMap.zoom = Math.max(...spans) / Math.min(...spans);
    }
    const { fit, scale, x: middleX, y: middleY } = worldMap.frame = worldMapFrame(info, canvas.width, canvas.height, worldMap.zoom, worldMap.center || (worldMap.chosen ? null : people[0]?.map === name ? people[0] : null));
    const percent = canvas.parentElement?.querySelector(".wm-float.tr b");
    if (percent) percent.textContent = Math.round(scale / fit * 100) + "%";
    const left = canvas.width / 2 - (middleX - info.minX) * scale, top = canvas.height / 2 - (middleY - info.minY) * scale, project = (x, y) => [left + (x - info.minX) * scale, top + (y - info.minY) * scale];
    const last = worldMap.sceneFrame, ratio = last ? scale / last.scale : 1;
    pen.imageSmoothingEnabled = false;
    if (worldMap.settle && last?.name === name) pen.drawImage(worldMap.scene, left - last.left * ratio, top - last.top * ratio, worldMap.scene.width * ratio, worldMap.scene.height * ratio);
    else {
      pen.drawImage(worldMapScene(name, data, info, project, scale, canvas.width, canvas.height, redraw), 0, 0);
      worldMap.sceneFrame = { name, scale, left, top };
    }
    const target = stateFor(LEADER_NAME).monsterMode, tag = (text, x, y, back, color) => {
      font(11.5);
      const width = pen.measureText(text).width + 12 * unit;
      pen.fillStyle = back;
      pen.beginPath(); pen.roundRect(x, y, width, 18 * unit, 4 * unit); pen.fill();
      pen.fillStyle = color;
      pen.fillText(text, x + 6 * unit, y + 13 * unit);
      return width;
    };
    const pin = (x, y, color, text) => {
      pen.beginPath(); pen.arc(x, y - 13 * unit, 7.5 * unit, Math.PI * 0.85, Math.PI * 2.15); pen.lineTo(x, y); pen.closePath();
      pen.fillStyle = color; pen.fill(); pen.lineWidth = 1.6 * unit; pen.strokeStyle = "rgba(0,0,0,.75)"; pen.stroke();
      if (text) { font(9); pen.fillText(text, x, y); return; }
      pen.beginPath(); pen.arc(x, y - 13 * unit, 2.8 * unit, 0, Math.PI * 2); pen.fillStyle = "#fff"; pen.fill();
    };
    (data.packs || []).forEach((pack) => {
      const boss = isWorldBoss(pack.type);
      if (!worldMap.layers[boss ? "bosses" : "spawns"]) return;
      const [x, y] = project(pack.boundary[0], pack.boundary[1]), width = (pack.boundary[2] - pack.boundary[0]) * scale, height = (pack.boundary[3] - pack.boundary[1]) * scale, current = pack.type === target;
      pen.lineWidth = (current ? 2 : 1.2) * unit;
      pen.strokeStyle = current ? "#d4f84a" : boss ? "#f0524f" : "rgba(255,255,255,.55)";
      pen.setLineDash([6 * unit, 4 * unit]);
      if (current) { pen.fillStyle = "rgba(212,248,74,.14)"; pen.fillRect(x, y, width, height); }
      pen.strokeRect(x, y, width, height);
      pen.setLineDash([]);
      tag((boss ? "☠ " : "") + monsterTitle(pack.type) + (pack.count > 1 ? " ×" + pack.count : ""), x + 3 * unit, y + 3 * unit, current ? "#d4f84a" : boss ? "#c93532" : "rgba(13,16,25,.78)", current ? "#161a08" : "#fff");
    });
    const here = people.filter((person) => person.map === name);
    if (worldMap.layers.paths) here.forEach((person) => {
      if (person.to?.map !== name) return;
      pen.strokeStyle = person.color; pen.lineWidth = 2.4 * unit; pen.setLineDash([7 * unit, 5 * unit]);
      pen.beginPath(); pen.moveTo(...project(person.x, person.y)); pen.lineTo(...project(person.to.x, person.to.y)); pen.stroke(); pen.setLineDash([]);
    });
    here.forEach((person) => pin(...project(person.x, person.y), person.color));
    const taken = [];
    here.forEach((person) => {
      let [x, y] = project(person.x, person.y);
      y += 3 * unit;
      while (taken.some((other) => Math.abs(other[0] - x) < 95 * unit && Math.abs(other[1] - y) < 19 * unit)) y += 19 * unit;
      taken.push([x, y]);
      font(11.5);
      tag(person.name, x - pen.measureText(person.name).width / 2 - 6 * unit, y, person.color, "#10131b");
    });
  }
  /** What somebody is doing, in a few words. */
  function worldMapActivity(name) {
    const own = stateFor(name), state = characterStateFor(name), travel = own.travelDiagnostics;
    if (state.rip || own.rip) return "Fallen";
    if (own.scriptPaused) return "Paused";
    if (own.targetName && own.targetLive) return "Fighting " + own.targetName;
    if (travel?.routeActive || travel?.characterMoving) return "Walking" + (travel.destination?.map && travel.destination.map !== own.map ? " to " + travel.destination.map : "");
    return safeText(state.currentAction || state.phase || own.action || own.step || (own.selectedMonster ? "Looking for " + monsterTitle(own.selectedMonster) : "Idle"));
  }
  const mapName = (map) => String(map || "").replace(/^[a-z]/, (letter) => letter.toUpperCase());
  function worldMapPeople() {
    return [...activeTrioTeam().map((member) => member.name), MERCHANT_NAME].map((name, index) => {
      const state = characterStateFor(name), spot = entry(name + ".TrioMovement.position")?.value, own = stateFor(name), newest = isObject(spot) && timestamp(spot.updatedAt) > (timestamp(state.updatedAt) || 0) ? spot : { map: state.map ?? own.map, x: state.x ?? own.x, y: state.y ?? own.y };
      const travel = own.travelDiagnostics;
      return { name, color: name === MERCHANT_NAME ? "#e0b341" : CLASS_COLORS[state.ctype || own.ctype] || WORLD_MAP_COLORS[index % 3], map: newest.map, x: Number(newest.x), y: Number(newest.y), to: travel?.routeActive || travel?.characterMoving ? travel.nextWaypoint || travel.activeMoveGoal || travel.destination : null };
    }).filter((person) => person.map && Number.isFinite(person.x) && Number.isFinite(person.y));
  }
  function renderMapPanel(content, panel) {
    readBossRadar(panel);
    const people = worldMapPeople(), maps = [...new Set([...people.map((person) => person.map), "main", ...(worldMap.chosen ? [worldMap.chosen] : [])])];
    const name = worldMap.chosen || people[0]?.map || "main", here = people.filter((person) => person.map === name), data = readWorldMap(name, () => renderActive(panel)), leader = stateFor(LEADER_NAME);
    const button = (text, run, kind = "", title = "") => { const node = make("button", { type: "button", class: kind, text, title }); node.addEventListener("click", run); return node; };
    const goTo = (map) => { Object.assign(worldMap, { chosen: map, center: null, touched: false, shown: "" }); renderActive(panel); };
    const fresh = !panel._worldCanvas, canvas = panel._worldCanvas ||= make("canvas", { width: 1080, height: 720 });
    const redraw = () => { if (canvas.isConnected) drawWorldMap(canvas, worldMap.chosen || worldMapPeople()[0]?.map || "main", worldMapPeople(), redraw); };
    if (fresh) { worldMapControls(canvas, redraw); new ResizeObserver(redraw).observe(canvas); }
    const show = (x, y) => { worldMap.chosen = name; worldMap.center = { x, y }; if (worldMap.frame && worldMap.frame.scale < 0.8) { worldMap.zoom = 0.8 / worldMap.frame.fit; worldMap.touched = true; } renderActive(panel); };
    const layer = (id, label) => button(label + (worldMap.layers[id] ? " ON" : " OFF"), () => { worldMap.layers[id] = !worldMap.layers[id]; window.localStorage.setItem("caracal-world-map-layers", JSON.stringify(worldMap.layers)); renderActive(panel); }, worldMap.layers[id] ? "on" : "");
    const person = (one, away) => { const card = make("button", { type: "button", class: "wm-spot", title: away ? "Show " + one.map : "Put in the middle" }, make("i"), make("span", { text: one.name }), make("code", { text: Math.round(one.x) + ", " + Math.round(one.y) + " ⌖" }), make("small", { text: (away ? mapName(one.map) + " · " : "") + worldMapActivity(one.name) })); card.style.setProperty("--c", one.color); card.addEventListener("click", () => { if (away) goTo(one.map); else show(one.x, one.y); }); return card; };
    const zone = (pack) => {
      const boss = isWorldBoss(pack.type), hunted = pack.type === leader.monsterMode, middle = pack.boundary && [(pack.boundary[0] + pack.boundary[2]) / 2, (pack.boundary[1] + pack.boundary[3]) / 2], card = make("button", { type: "button", class: "wm-spot zone" + (hunted ? " pick" : "") }, make("span", { text: monsterTitle(pack.type) + (pack.count > 1 ? " ×" + pack.count : "") }),
        hunted ? gxPill("HUNTING", "sq lime") : boss || pack.live ? gxPill(pack.live ? "LIVE BOSS" : "WORLD BOSS", "sq red") : make("span"), make("small", { text: middle ? Math.round(middle[0]) + ", " + Math.round(middle[1]) : pack.note }));
      card.addEventListener("click", () => { if (middle) show(...middle); });
      return card;
    };
    const packs = (data?.packs || []).slice().sort((a, b) => Number(b.type === leader.monsterMode) - Number(a.type === leader.monsterMode) || Number(isWorldBoss(a.type)) - Number(isWorldBoss(b.type)) || monsterTitle(a.type).localeCompare(monsterTitle(b.type)));
    const live = bossRadar.bosses.filter((boss) => boss.live && boss.map === name && SERVER_NAME(boss.region, boss.id) === SERVER_NAME(leader.serverRegion, leader.serverId)).map((boss) => ({ type: boss.type, live: true, note: "Seen here " + ago(boss.seen) }));
    const elsewhere = people.filter((one) => one.map !== name);
    content.append(make("div", { class: "gx-top" }, make("div", { class: "wm-chips" }, ...maps.map((map) => button(mapName(map) + (people.some((one) => one.map === map) ? " (" + people.filter((one) => one.map === map).length + ")" : ""), () => goTo(map), map === name ? "on" : "")))),
      make("div", { class: "wm-main" }, make("div", { class: "wm-map" }, canvas,
        make("div", { class: "wm-float tl" }, button("Follow " + (className(leader.ctype) || "Leader"), () => goTo(""), worldMap.chosen ? "" : "go"), layer("spawns", "Spawns"), layer("paths", "Paths"), layer("bosses", "Bosses")),
        make("div", { class: "wm-float tr" }, button("−", () => worldMapZoom(canvas, 1 / 1.5, null, redraw), "", "Zoom out"), make("b", { text: "100%" }), button("+", () => worldMapZoom(canvas, 1.5, null, redraw), "", "Zoom in"), button("Fit", () => { Object.assign(worldMap, { zoom: 1, center: null, touched: true }); redraw(); }, "", "Show the whole map")),
        make("div", { class: "wm-float bl" }, "Cursor: ", make("b", { text: name }), " · Scroll to zoom · Drag to pan")),
      make("div", { class: "wm-side" }, make("h4", { text: "Party on map (" + here.length + ")" }), ...here.map((one) => person(one, false)), here.length ? null : make("div", { class: "gx-label", text: "Nobody is here." }),
        ...(elsewhere.length ? [make("h4", { text: "Elsewhere (" + elsewhere.length + ")" }), ...elsewhere.map((one) => person(one, true))] : []),
        make("h4", { text: "Map zones (" + (packs.length + live.length) + ")" }), ...live.map(zone), ...packs.map(zone))));
    drawWorldMap(canvas, name, people, redraw);
  }

  const PARTY_AI_SHARED = ["pullPressureVeto", "allowPriestAbsorb", "enablePriestRevive", "enableWarcry", "joinLiveEvents", "grinchHop", "bossPvpServers", "witchCipher", "dailyCave", "monsterHuntsEnabled", "courierEnabled", "autoEquipCourierUpgrades", "minimumPullHpRatio", "healBelow", "minimumCombatMembers"];
  function renderPartyAiPanel(content, panel) {
    const values = trioValues(planState()), form = make("form", { class: "gx-main" }), fields = TRIO_OPTION_GROUPS.flatMap((group) => group.fields).filter((field, index, all) => PARTY_AI_SHARED.includes(field.key) && all.findIndex((other) => other.key === field.key) === index);
    const shared = make("fieldset", { style: { border: "0", padding: "0", margin: "0" } }, renderOptionGroup({ title: "Whole team", fields }, values));
    form.append(planPicker(panel), make("div", { class: "pi-sub", text: "The switches used most, in one place. Every number and the weapons are in the class windows." }), shared);
    const classes = (huntPlan() === "wolf" ? [teamRoles().wolf] : teamRoles().trio).map((name) => ({ name, ctype: stateFor(name).ctype })).filter((member) => member.ctype).map((member) => {
      const group = { title: member.name, fields: trioClassGroups(member.ctype).flatMap((item) => item.fields).filter((field) => field.type === "boolean") };
      const own = trioClassValues(planState(), member.ctype), box = make("fieldset", { style: { border: "0", padding: "0", margin: "0" } }, renderOptionGroup(group, own));
      form.append(box);
      return { ...member, group, own, box };
    });
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const options = Object.assign(trioSharedValues(), collectTrioValues(shared, [{ fields }]));
      const changed = classes.map((member) => ({ member, picked: collectTrioValues(member.box, [member.group]) })).filter(({ member, picked }) => Object.entries(picked).some(([key, value]) => value !== Boolean(member.own[key])));
      if (changed.length) options.classOptions = Object.fromEntries(changed.map(({ member, picked }) => [member.ctype, { ...member.own, ...picked }]));
      void sendTrioControl(panel, "options", { options });
    });
    footer(panel, panelButton("APPLY", () => form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })), "primary"), panelButton("ALL SETTINGS", () => openDashboard("trio-options")), make("span", { class: "pi-menu-status", "data-pi-dashboard-inline-status": "" })).style.margin = "0";
    content.append(form);
  }

  const TIMELINE_KINDS = { death: ["Deaths", "#ff7777"], hunt: ["Hunts", "#62d985"], drop: ["Valuable drops", "#ffd23f"], cave: ["Cave", "#c58cff"], restart: ["Restarts", "var(--gx-lime)"] };
  let timelineKind = "report";
  /** What happened, newest first, put together from what the characters already save. */
  function timelineEntries() {
    const list = [], add = (at, kind, text) => { if (Number.isFinite(Number(at)) && at > 0) list.push({ at: Number(at), kind, text }); };
    activeTrioTeam().forEach(({ name }) => {
      const deaths = entry(name + ".FarmMetrics.deaths")?.value;
      (Array.isArray(deaths) ? deaths : []).forEach((death) => add(death.at, "death", `${name} died in ${death.map}${death.by ? " to " + monsterTitle(death.by) : ""}`));
    });
    const outcomes = { completed: "done", abandoned: "given up", expired: "ran out of time" };
    (huntRecord()?.history || []).forEach((hunt) => add(hunt.at, "hunt", `${hunt.count} × ${monsterTitle(hunt.type)} ${outcomes[hunt.outcome] || hunt.outcome} (${merchantDuration(hunt.ms)})`));
    (entry("CaracAL.Loot.v2")?.value?.events || []).filter((event) => isValuable(event.item)).forEach((event) => add(event.at, "drop", `${event.characterName} found ${number(event.quantity, 1) > 1 ? event.quantity + " × " : ""}${itemTitle(event.item)}`));
    (savedRecord("cstore_droid_trio_cave_history_v1") || []).forEach((run) => add(run.at, "cave", `Cave run: ${run.minutes} min, floor ${run.floor}, ${run.deaths ? run.deaths + " deaths" : "no deaths"}`));
    const watchdog = entry(TRIO_WATCHDOG_LOG_KEY)?.value;
    (Array.isArray(watchdog) ? watchdog : []).forEach((item) => add(timestamp(item.at), "restart", `${item.name}: ${safeText(item.status).replaceAll("_", " ")}${item.reason ? " (" + item.reason + ")" : ""}`));
    return list.sort((a, b) => b.at - a.at);
  }
  const AWAY_KEY = "caracal_away_v1", AWAY_MS = 45 * 60000;
  let awayTimes = {}, awayNotedAt = 0;
  try { awayTimes = JSON.parse(localStorage.getItem(AWAY_KEY)) || {}; } catch { }
  /** Remembers when somebody last used this page. A break of 45 minutes or more becomes the time the report covers. */
  function noteAwayTime() {
    const at = Date.now();
    if (at - awayNotedAt < 60000) return;
    awayNotedAt = at;
    if (awayTimes.seen && at - awayTimes.seen >= AWAY_MS) awayTimes.from = awayTimes.seen;
    awayTimes.seen = at;
    try { localStorage.setItem(AWAY_KEY, JSON.stringify(awayTimes)); } catch { }
  }
  ["pointerdown", "pointermove", "keydown", "wheel"].forEach((name) => addEventListener(name, noteAwayTime, { passive: true, capture: true }));

  const report = { range: "", since: 0, at: 0, data: null, gold: null };
  function reportSince() {
    const from = number(awayTimes.from), hours = Number(report.range);
    return hours ? Date.now() - hours * 3600000 : Math.max(from || Date.now() - 8 * 3600000, Date.now() - 7 * 86400000);
  }
  /** Asks the server for the kills, loot and gold of the chosen time, at most once a minute. */
  function readReport(panel) {
    if (Date.now() - report.at < 60000) return;
    report.at = Date.now();
    const since = report.since = Math.round(reportSince());
    const read = (query) => fetch("/pi-monitor/stats?" + query + "=" + since, { cache: "no-store", credentials: "same-origin" }).then((response) => response.json());
    Promise.all([read("since"), read("ledger")]).then(([data, gold]) => {
      if (since !== report.since || !data.ok || !gold.ok) return;
      Object.assign(report, { data, gold });
      if (panel.isConnected) renderActive(panel);
    }).catch(() => { });
  }
  /** What happened since the last visit: totals, gold, finds, kills and what went wrong. */
  function renderReport(body, panel, all) {
    readReport(panel);
    const from = number(awayTimes.from), pick = (range) => { Object.assign(report, { range, at: 0, data: null }); renderActive(panel); };
    body.append(gxTabs([["", from ? "Since you left" : "Last 8 h"], ["1", "1 h"], ["8", "8 h"], ["24", "24 h"]].filter(([id]) => from || id !== "8"), report.range, pick, true));
    const { data, gold, since } = report;
    if (!data) { body.append(make("div", { class: "gx-label", text: "Reading…" })); return; }
    const total = (map) => Object.values(map || {}).reduce((sum, value) => sum + value, 0), seen = all.filter((item) => item.at >= since), hours = Math.max(0.05, (Date.now() - since) / 3600000);
    const kills = total(data.kills), xp = total(data.xp), net = total(gold.income) - total(gold.spending), deaths = seen.filter((item) => item.kind === "death").length;
    const hunts = (huntRecord()?.history || []).filter((hunt) => hunt.at >= since && hunt.outcome === "completed").reduce((sum, hunt) => sum + number(hunt.holders, 1), 0);
    body.append(make("div", { class: "gx-label", text: `From ${clockText(since)} until now, ${merchantDuration(Date.now() - since)}` }));
    body.append(panelTiles(panelTile("Gold", (net < 0 ? "−" : "+") + compact(Math.abs(net)), "income minus spending"), panelTile("XP", compact(xp), compact(xp / hours) + " per hour"), panelTile("Kills", compact(kills), compact(kills / hours) + " per hour"),
      panelTile("Hunts done", hunts, "one token each"), panelTile("Deaths", deaths, deaths ? "see below" : "nobody died")));
    const goldCard = panelCard("GOLD"), sides = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: "4px 22px" } });
    [["income", "+", "#62d985"], ["spending", "−", "#ff9f9f"]].forEach(([side, sign, color]) => {
      const rows = Object.entries(gold[side] || {}).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
      sides.append(make("div", {}, ...(rows.length ? rows : [["No " + side, 0]]).map(([name, value]) => make("div", { style: { display: "flex", justifyContent: "space-between", padding: "2px 0" } }, make("span", { text: name }), make("b", { style: { color }, text: value ? sign + compact(value) : "" })))));
    });
    goldCard.append(sides);
    const list = (title, rows, monster) => {
      const card = panelCard(title), grid = make("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(170px,1fr))", gap: "4px 10px" } });
      rows.forEach(([id, name, count, detail]) => grid.append(make("div", { style: { display: "flex", gap: "7px", alignItems: "center", minWidth: "0" } }, gxPicture(id, 28, { monster }), make("span", { style: { minWidth: "0" } }, make("div", { text: `${number(count).toLocaleString()} × ${name}` }), detail ? make("div", { class: "gx-label", text: detail }) : ""))));
      card.append(rows.length ? grid : make("div", { class: "gx-label", text: "Nothing" }));
      return card;
    };
    const finds = Object.entries(data.items).map(([id, count]) => [id, itemTitle(id), count, number(gameCatalogItem(id)?.value) * count]).sort((a, b) => b[3] - a[3]).slice(0, 12).map((row) => [...row.slice(0, 3), "worth " + compact(row[3])]);
    const hunted = Object.entries(data.kills).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, count]) => [id, monsterTitle(id), count]);
    const notes = seen.filter((item) => item.kind !== "hunt").slice(0, 40), noteCard = panelCard("WORTH KNOWING");
    notes.forEach((item) => noteCard.append(timelineRow(item)));
    if (!notes.length) noteCard.append(make("div", { class: "gx-label", text: "No deaths, valuable drops, caves or restarts." }));
    body.append(goldCard, list("BEST FINDS", finds), list("KILLS", hunted, true), noteCard);
  }
  function timelineRow(item) {
    return make("div", { style: { display: "grid", gridTemplateColumns: "76px 10px minmax(0,1fr)", gap: "8px", alignItems: "center", padding: "3px 0" } }, make("span", { class: "gx-label", text: new Date(item.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) }),
      make("span", { style: { width: "8px", height: "8px", borderRadius: "50%", background: TIMELINE_KINDS[item.kind][1] } }), make("span", { text: item.text }));
  }
  function renderTimelinePanel(content, panel) {
    const all = timelineEntries(), body = make("div", { class: "gx-main" });
    content.append(make("div", { class: "gx-top" }, gxTabs([["report", "Report"], ["loot", "Loot Feed"], ["all", "All"], ...Object.entries(TIMELINE_KINDS).map(([kind, [label]]) => [kind, `${label === "Valuable drops" ? "Drops" : label} (${all.filter((item) => item.kind === kind).length})`])], timelineKind, (kind) => { timelineKind = kind; renderActive(panel); })));
    if (timelineKind === "loot") {
      renderLootFeed(content, panel);
      return;
    }
    if (timelineKind === "report") {
      renderReport(body, panel, all);
      content.append(body);
      return;
    }
    const shown = all.filter((item) => timelineKind === "all" || item.kind === timelineKind).slice(0, 150);
    let day = "";
    shown.forEach((item) => {
      const date = new Date(item.at), title = date.toLocaleDateString([], { weekday: "long", day: "numeric", month: "short" });
      if (title !== day) body.append(make("div", { class: "gx-h", style: { marginTop: "8px" }, text: day = title }));
      body.append(timelineRow(item));
    });
    if (!shown.length) body.append(make("div", { class: "gx-label", text: timelineKind === "death" ? "No deaths since this window exists. They are noted from now on." : "Nothing saved yet." }));
    content.append(body);
  }

  let lootFeedValuable = false;
  function renderLootFeed(content, panel) {
    const body = make("div", { class: "gx-main" }), loot = entry("CaracAL.Loot.v2")?.value || {}, events = (loot.events || []).slice().sort((a, b) => b.at - a.at), hour = events.filter((event) => Date.now() - event.at < 3600000);
    const team = activeTrioTeam().map((member) => ({ data: trioStatsRecord(member.name) }));
    body.append(panelTiles(panelTile("Gold / hour", compact(team.reduce((sum, member) => sum + (recentPerHour(member.data, "gold") || 0), 0)), "looted, last 30 minutes", "#8a7a2c"), panelTile("Items, last hour", hour.length),
      panelTile("Worth, last hour", compact(hour.reduce((sum, event) => sum + (gameCatalogItem(event.item)?.value || 0) * number(event.quantity, 1), 0)) + " gold", "base value of the items")));
    const only = make("input", { type: "checkbox", class: "gx-check", checked: lootFeedValuable });
    only.addEventListener("change", () => { lootFeedValuable = only.checked; renderActive(panel); });
    body.append(gxLine(make("label", { style: { display: "flex", gap: "5px", alignItems: "center" } }, only, "only valuable ones (100,000 gold or more, and keys)")));
    events.filter((event) => !lootFeedValuable || isValuable(event.item)).slice(0, 120).forEach((event) => body.append(make("div", { style: { display: "grid", gridTemplateColumns: "26px minmax(0,1fr) auto", gap: "8px", alignItems: "center", padding: "3px 0", borderBottom: "1px solid var(--gx-edge)" } },
      gxPicture(event.item, 32), make("span", {}, make("span", { style: { color: isValuable(event.item) ? "#ffd23f" : "" }, text: (number(event.quantity, 1) > 1 ? event.quantity + " × " : "") + itemTitle(event.item) }), make("span", { class: "gx-label", text: " · " + event.characterName + (event.monster ? " · " + monsterTitle(event.monster) : "") })), make("span", { class: "gx-label", title: clockText(event.at), text: ago(event.at) }))));
    if (!events.length) body.append(make("div", { class: "gx-label", text: "No drops saved yet." }));
    content.append(body);
  }

  const xpPlan = { name: "", level: 0 };
  function renderXpPlanner(content, panel) {
    const body = make("div", { class: "gx-main" }), team = activeTrioTeam().map((member) => member.name), name = team.includes(xpPlan.name) ? xpPlan.name : LEADER_NAME, state = stateFor(name), level = number(state.level, 1);
    const target = Math.max(level + 1, xpPlan.level || level + 1), levels = trioGameData.levels || {};
    let need = Math.max(0, number(state.max_xp) - number(state.xp));
    for (let next = level + 1; next < target; next += 1) need += number(levels[next]);
    const who = make("select", { class: "gx-select" }, ...team.map((member) => make("option", { value: member, text: member }))), goal = make("input", { class: "gx-input", type: "number", min: level + 1, max: 120, value: target, style: { width: "70px" } });
    who.value = name;
    who.addEventListener("change", () => { Object.assign(xpPlan, { name: who.value, level: 0 }); renderActive(panel); });
    goal.addEventListener("change", () => { xpPlan.level = Math.min(120, Math.round(number(goal.value))); renderActive(panel); });
    const now = recentPerHour(trioStatsRecord(name), "xp"), time = (rate) => rate > 0 ? merchantDuration(need / rate * 3600000) : "—";
    body.append(gxLine(who, "from level " + level + " to", goal), panelTiles(panelTile("XP needed", compact(need)), panelTile("At today's pace", time(now), now === null ? "" : compact(now) + " XP/h, last 30 minutes"), panelTile("Until level " + (level + 1), now > 0 ? merchantDuration((number(state.max_xp) - number(state.xp)) / now * 3600000) : "—")));
    const measured = Object.entries((entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? ".LoneWolf." : ".Trio.") + "targetPerformance") || entry(LEADER_NAME + (window.CARACAL_TEAM?.loneWolf ? "_LoneWolf" : "") + ".Combat.targetPerformance"))?.value || {}).filter(([, item]) => number(item.elapsedMs) >= 180000 && number(item.xp) > 0)
      .map(([type, item]) => ({ type, rate: item.xp / item.elapsedMs * 3600000, gold: item.gold / item.elapsedMs * 3600000, at: item.updatedAt })).sort((a, b) => b.rate - a.rate);
    const farm = new Set(trioGameData.monsters.map((monster) => monster.type)), table = panelCard("MEASURED BY THE WARRIOR");
    table.append(gxTable(["Monster", "XP / hour", "Time", "Gold / hour", "Measured"], measured.map((row) => [make("span", { style: { display: "flex", gap: "6px", alignItems: "center", color: farm.has(row.type) ? "" : "#c58cff" } }, gxPicture(row.type, 26, { monster: true }), monsterTitle(row.type)), compact(row.rate), time(row.rate), compact(row.gold), ago(row.at)]), "minmax(140px,1.4fr) 80px 90px 80px 110px"),
      make("div", { class: "gx-label", text: "Taken over up to 30 minutes of fighting each. Purple ones are bosses and events, which are not there all the time. All three get about the same XP." }));
    body.append(table);
    content.append(body);
  }
  function renderQuickActions(content, panel) {
    const body = make("div", { class: "gx-main" }), group = (title, ...buttons) => { const box = panelCard(title); box.append(gxLine(...buttons)); body.append(box); };
    const merchantJob = (label, action, question) => panelButton(label, () => { if (!question || window.confirm(question)) void sendMerchantAction(panel, action); });
    group("FIGHTERS", regroupButton(panel), panelButton("PAUSE", () => fightersControl(panel, "pause"), "danger"), panelButton("RESUME", () => fightersControl(panel, "resume"), "primary"), panelButton("REFRESH BAGS", () => sendTrioInventoryControl(panel, "syncAll")));
    group("MERCHANT", merchantJob("SEND COURIER", "courier", "Send the Merchant to the Trio now? He buys missing potions with his gold."), merchantJob("LUCK PATROL", "patrol"));
    group("OPEN", ...[["Bags", "trio-inventory"], ["Activity log", "trio-log"], ["Merchant log", "merchant-log"], ["Runtime", "trio-runtime"], ["Hunt", "trio-hunt"], ["Loot rules", "merchant-loot"]].map(([label, id]) => panelButton(label.toUpperCase(), () => openDashboard(id))));
    body.append(make("div", { class: "gx-label", text: "Pausing and regrouping ask first. The Merchant sells by his loot rules by himself, so there is no button for that." }));
    content.append(body);
  }

  const TRIO_PANELS = {
    "trio-combat": ["Combat & XP", 560, renderCombatPanel], "trio-dungeons": ["Cave & Crypt", 640, renderDungeonPanel], "trio-bosses": ["Boss Radar", 640, renderBossPanel], "trio-gear": ["Gear & Loadout", 900, renderGearPanel],
    "trio-map": ["World Map", 900, renderMapPanel], "trio-ai": ["Party AI", 520, renderPartyAiPanel], "trio-timeline": ["Session & Loot", 560, renderTimelinePanel],
    "trio-loot-feed": ["Loot Feed", 520, renderLootFeed], "trio-xp-planner": ["XP Planner", 640, renderXpPlanner], "trio-quick": ["Quick Actions", 520, renderQuickActions],
  };

   /** Draws the window again. Within the same view everything stays scrolled where it is. */
   function renderActive(panel) {
     const dashboardId = panel?.dataset?.piDashboardId || activeDashboard;
     activeDashboard = dashboardId;
     const content = panel.querySelector("[data-pi-dashboard-content]");
     if (!content) return;
     if (["trio-options", "trio-warrior-options", "trio-priest-options", "trio-ranger-options", "trio-rogue-options", "trio-mage-options", "trio-hunt", "trio-hunt-menu", "trio-ai", "merchant-config", "merchant-settings"].includes(dashboardId)) panel.querySelector(".pi-actions")?.remove();
     if (dashboardId === "merchant-upgrade") {
       const rules = content.querySelector(".m3-upgrade-rules");
       const results = content.querySelector(".m3-upgrade-results");
       if (rules && results) panel.upgradeScroll = [rules.scrollTop, results.scrollTop];
     }
     const view = () => dashboardId === "merchant-upgrade" ? merchantLabTab + merchantGoalTab : dashboardId + (gxTab[dashboardId] || "");
     const scrolled = panel._renderedView === view() ? scrollPlaces(content) : [];
     content.replaceChildren();
     if (dashboardId === "merchant-dashboard") renderMerchantDashboard(content);
     else if (dashboardId === "merchant-stand") renderMerchantStand(content, panel);
     else if (dashboardId === "merchant-market") renderMerchantMarket(content, panel);
     else if (dashboardId === "merchant-market-trends") renderMerchantMarketTrendsWindow(content, panel);
     else if (dashboardId === "merchant-log") renderMerchantLog(content);
     else if (dashboardId === "merchant-server") renderMerchantServer(content, panel);
     else if (dashboardId === "merchant-config" || dashboardId === "merchant-settings") renderMerchantConfig(content, panel);
     else if (dashboardId === "merchant-route") renderMerchantRoute(content, panel);
     else if (dashboardId === "merchant-loot") renderMerchantLoot(content, panel);
     else if (dashboardId === "merchant-upgrade") renderMerchantUpgrade(content, panel);
     else if (dashboardId === "merchant-anniversary") renderMerchantAnniversary(content, panel);
     else if (dashboardId === "merchant-deliver") renderMerchantDeliver(content, panel);
     else if (dashboardId === "merchant-craft") renderMerchantCraft(content, panel);
     else if (dashboardId === "merchant-ponty") {
       renderMerchantPonty(content, panel);
       if (panel.pontyShow) content.querySelector(`[data-ponty-row="${CSS.escape(panel.pontyShow)}"]`)?.scrollIntoView({ block: "nearest" });
       panel.pontyShow = "";
     }
     else if (dashboardId === "gear-tiers") renderGearTiers(content, panel);
     else if (dashboardId === "trio-options") renderTrioOptions(content, panel);
     else if (dashboardId === "trio-warrior-options") renderTrioClassOptions(content, panel, "Warrior", "warrior", TRIO_WARRIOR_OPTION_GROUPS, "Carry both sets in the Warrior’s bag. Original hand uses the gear worn when swapping starts. Two-handed weapons clear the off hand. Cleave and Stomp also require multi-target attacks.");
     else if (dashboardId === "trio-priest-options") renderTrioClassOptions(content, panel, "Priest", "priest", TRIO_PRIEST_OPTION_GROUPS, "Only for the Priest. The other classes have their own window.");
     else if (dashboardId === "trio-ranger-options") renderTrioClassOptions(content, panel, "Ranger", "ranger", TRIO_RANGER_OPTION_GROUPS, "Only for the Ranger. The other classes have their own window.");
     else if (dashboardId === "trio-rogue-options") renderTrioClassOptions(content, panel, "Rogue", "rogue", [], "Quick skills and Mental Burst also apply to solo crab farming.");
     else if (dashboardId === "trio-mage-options") renderTrioClassOptions(content, panel, "Mage", "mage", [], "Kiting is off by default. The burst reserve limits how much MP Mana Burst can spend.");
     else if (dashboardId === "trio-hunt") renderTrioHunt(content, panel);
     else if (dashboardId === "trio-hunt-menu") renderTrioHuntCatalog(content, panel);
     else if (dashboardId === "trio-hunt-sub") renderTrioHuntSub(content, panel);
     else if (TRIO_PANELS[dashboardId]) TRIO_PANELS[dashboardId][2](content, panel);
     else if (dashboardId === "trio-log") renderTrioLog(content, panel);
     else if (dashboardId === "trio-inventory") renderTrioInventory(content, panel);
     else if (dashboardId === "trio-runtime") renderTrioRuntime(content, panel);
     else if (dashboardId === "trio-stats") renderTrioStats(content);
     else if (dashboardId === "trio-graphs") renderTrioGraphs(content);
     else if (dashboardId === "alts") renderAlts(content, panel);
     else if (dashboardId === "logistics") renderLogistics(content, panel);
     else if (dashboardId === "drop-calculator") renderDropCalculator(content, panel);
     else if (dashboardId === "mail") renderMail(content, panel);
     else if (dashboardId === "catalog") renderCatalog(content);
     else if (dashboardId === "bestiary") renderBestiary(content, panel);
     else if (dashboardId === "skills") renderSkills(content, panel);
     else if (dashboardId === "bank") renderBank(content, panel);
     else if (dashboardId === "logs") renderLogs(content);
     else if (dashboardId === "script-storage") renderStorageEditor(content, panel);
     lockWindow(content);
     panel._renderedView = view();
     restoreScroll(content, scrolled);
     const notice = panel.__piDashboardNotice || null;
     statusNode(panel, notice?.message || "", notice?.error || false, false);
   }
   async function loadAndRender(panel) { const dashboardId = panel?.dataset?.piDashboardId || activeDashboard; activeDashboard = dashboardId; try { statusNode(panel, "Reading shared CaracAL localStorage...", false, false); if (!(["catalog", "bestiary"].includes(dashboardId) && activeSnapshot)) activeSnapshot = await readSnapshot(); if (["merchant-dashboard", "merchant-server", "merchant-anniversary"].includes(dashboardId)) { statusNode(panel, "Reading the active merchant runtime...", false, false); await readMerchantLiveState(); } if (dashboardId === "merchant-stand") { statusNode(panel, "Reading the actual merchant stand slots...", false, false); await readMerchantStandState(); await readMerchantMarketState(false, "merchant-market").catch(() => null); } if (["merchant-market", "merchant-market-trends"].includes(dashboardId)) { statusNode(panel, "Reading visible player stands from the game runtime...", false, false); await readMerchantMarketState(false, dashboardId); } if (dashboardId === "skills") { statusNode(panel, "Reading live merchant skills...", false, false); await readMerchantSkillsState().catch(() => {}); } const needsMonsterData = (TRIO_PANELS[dashboardId] || ["trio-options", "trio-hunt", "trio-hunt-menu", "trio-hunt-sub", "trio-stats", "bestiary", "drop-calculator", "catalog", "skills"].includes(dashboardId)) && !trioGameData.monsters.length; const needsItemData = (TRIO_PANELS[dashboardId] || ["merchant-anniversary", "trio-warrior-options", "trio-stats", "catalog", "bank", "merchant-stand", "merchant-market", "merchant-market-trends", "merchant-loot", "merchant-ponty", "merchant-upgrade", "merchant-deliver", "merchant-craft", "gear-tiers", "alts"].includes(dashboardId)) && !trioGameData.items.length; if (needsMonsterData || needsItemData) { statusNode(panel, "Reading cached Adventure Land game data...", false, false); await readTrioGameData(); } if (dashboardId === "mail") { statusNode(panel, "Reading account mail through the server...", false, false); await readMail(); } if (dashboardId === "alts") { await altsLoad(); altsWatch(panel); } if (["logs", "merchant-log"].includes(dashboardId)) { statusNode(panel, "Reading server-persisted activity...", false, false); await readActivity().catch(() => activityState); } renderActive(panel); if (dashboardId === "alts") void altsProfile(altsState.name, panel); } catch (error) { statusNode(panel, error.message, true); } }
  function open(dashboardId, extra) {
    if (!dashboardTitle(dashboardId)) return;
    const panel = openDashboard(dashboardId, extra);
    if (dashboardId === "alts" && typeof extra === "string" && extra && altsState.name !== extra) {
      altsState.name = extra;
      if (altsState.data) { renderActive(panel); void altsProfile(extra, panel); }
    }
    if (dashboardId === "logistics" && extra && extra.item) {
      logistics.fetch.set(storagePickKey(extra.owner, extra.item), extra);
      if (activeSnapshot) renderActive(panel);
    }
    if (dashboardId === "bestiary" && typeof extra === "string" && extra) {
      if (panel.showMonsterDrops) panel.showMonsterDrops(extra);
      else panel.pendingMonsterId = extra;
    }
  }
  function closeAll() {
    document.querySelectorAll("." + WINDOW_CLASS).forEach((panel) => {
      stopRefresh(panel);
      panel.remove();
    });
  }
  /** Draws every open window again, after signing in or out. */
  function refresh() { document.querySelectorAll("." + WINDOW_CLASS).forEach((panel) => { void loadAndRender(panel); }); }
  window.PiScriptDashboards = { open, closeAll, refresh, serverSwitch, newTeam };
})();
