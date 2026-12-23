"use strict";
var inquirer = require("inquirer");
const fetch = (...args) =>
  import("node-fetch").then(({ default: fetch }) => fetch(...args));
const account_info = require("../account_info");
const fs = require("fs").promises;
const { constants } = require("fs");

async function make_auth(email, password) {
  const raw = await fetch("https://adventure.land/api/signup_or_login", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ email, password, only_login: true }),
  });
  if (!raw.ok) {
    throw new Error(`failed to call login api: ${raw.statusText}`);
  }
  const response = await raw.json();

  function find_auth(req) {
    const headerMap = typeof req.headers.raw === "function" ? req.headers.raw() : {};
    const singleCookie = req.headers.get("set-cookie");
    const cookies = headerMap["set-cookie"] || (singleCookie ? [singleCookie] : []);
    for (const cookie of cookies) {
      const match = /(?:^|;\s*)auth=([^;]+)/.exec(cookie);
      if (match && match[1]) return decodeURIComponent(match[1]);
    }
    return null;
  }
  if (response && response.success) {
    const auth = find_auth(raw) || response.auth || response.session;
    if (auth) return auth;
    console.warn("login accepted but the server returned no auth cookie");
    return null;
  }

  const reason =
    (response && (response.reason || response.message || response.error)) ||
    "unknown server response";
  console.warn(`login rejected by server: ${String(reason).slice(0, 160)}`);
  return null;
}

async function prompt_chars(all_chars) {
  const enabled_chars = [];
  while (true) {
    const char_question = {
      type: "list",
      message: `Which characters do you want to run?
Select 'Deploy' when you are done choosing`,
      name: "chara",
      choices: [
        { name: `Deploy ${enabled_chars.length} characters`, value: -1 },
      ].concat(
        all_chars.map((x, i) => ({
          value: i,
          name: (enabled_chars.includes(i) && `Disable ${x}`) || `Enable ${x}`,
        })),
      ),
      default: 1,
    };
    const { chara } = await inquirer.prompt([char_question]);
    if (chara == -1) {
      break;
    }
    if (enabled_chars.includes(chara)) {
      enabled_chars.splice(enabled_chars.indexOf(chara), 1);
    } else {
      enabled_chars.push(chara);
    }
  }
  return enabled_chars;
}

async function prompt_new_cfg() {
  let session = null;
  while (!session) {
    console.log("please enter your credentials");
    const { email, password } = await inquirer.prompt([
      {
        type: "input",
        name: "email",
        message: "Email",
      },
      {
        type: "password",
        message: "Password",
        name: "password",
        mask: "*",
      },
    ]);
    session = await make_auth(email, password);
    if (!session) {
      console.warn("email or password seems to be wrong.");
    }
  }
  const my_acc = await account_info(session);
  my_acc.auto_update = false;
  const all_realms = my_acc.response.servers.map((x) => x.key);
  const all_chars = my_acc.response.characters.map((x) => x.name);
  my_acc.destroy();
  const yesno_choice = [
    { value: true, name: "Yes" },
    { value: false, name: "No" },
  ];
  const enabled_chars = await prompt_chars(all_chars);
  if (enabled_chars.length <= 0) {
    console.warn("you did not enable any chars");
    console.log("but you can change that manually in the config file");
  }
  const { realm, use_bwi, use_minimap, port, typescript_enabled } =
    await inquirer.prompt([
      {
        type: "list",
        name: "realm",
        message: "Which realm do you want your chars to run in",
        choices: all_realms,
      },
      {
        type: "list",
        name: "typescript_enabled",
        message: "Do you want to enable TypeScript Integration?",
        choices: yesno_choice,
      },
      {
        type: "list",
        name: "use_bwi",
        message: "Do you want to use the web monitoring panel?",
        choices: yesno_choice,
      },
      {
        type: "list",
        name: "use_minimap",
        message: `Do you also want to enable the minimap?
If you want max performance you should choose no.`,
        choices: yesno_choice,
        when(answers) {
          return answers.use_bwi;
        },
      },
      {
        type: "number",
        name: "port",
        message: "What port would you like to run the web panel on?",
        when(answers) {
          return answers.use_bwi;
        },
        default: 9024,
      },
    ]);

  const conf_object = {
    session: session,
    use_pi_shared_local_storage: true,
    cull_versions: true,
    enable_TYPECODE: typescript_enabled,
    log_level: "info",
    log_sinks: [
      [
        "node",
        "./node_modules/logrotate-stream/bin/logrotate-stream",
        "./logs/caracAL.log.jsonl",
        "--keep",
        "3",
        "--size",
        "1500000",
      ],
      ["node", "./standalones/LogPrinter.js"],
    ],
    web_app: {
      enable_bwi: use_bwi,
      enable_minimap: use_minimap || false,
      expose_CODE: false,
      port: port || 9024,
    },
    characters: all_chars.reduce((acc, c_name, i) => {
      acc[c_name] = {
        realm: realm,
        enabled: enabled_chars.includes(i),
        version: 0,
      };
      if (typescript_enabled) {
        acc[c_name].typescript = "caracAL/examples/crabs_with_tophats.js";
      } else {
        acc[c_name].script = "caracAL/examples/crabs.js";
      }
      return acc;
    }, {}),
  };

  await fs.writeFile("./config.js", make_cfg_string(conf_object));
}

const fallback = (first, second) =>
  JSON.stringify(first !== undefined ? first : second, null, 2);

function make_cfg_string(conf_object = {}) {
  const ezpz = (key, substitute) =>
    `${key.split(".").pop()}: ${fallback(
      key
        .split(".")
        .reduce(
          (prev, curr) => (prev == undefined ? undefined : prev[curr]),
          conf_object,
        ),
      substitute,
    )}`;
  const characters = conf_object.characters || {
    Wizard: {
      realm: "EUPVP",
      script: "caracAL/examples/crabs.js",
      enabled: true,
      version: 0,
    },
    MERC: {
      realm: "USIII",
      script: "caracAL/tests/deploy_test.js",
      enabled: true,
      version: "halflife3",
    },
    GG: {
      realm: "ASIAI",
      typescript: "caracAL/examples/crabs_with_tophats.js",
      enabled: false,
      version: 0,
    },
  };
  return `module.exports = {
  ${ezpz("session", "1111111111111111-abc123ABCabc123ABCabc")}, 
  ${ezpz("use_pi_shared_local_storage", true)},
  ${ezpz("cull_versions", true)},
  ${ezpz("enable_TYPECODE", true)},
  ${ezpz("log_level", "info")},
  ${ezpz("log_sinks", [
    [
      "node",
      "./node_modules/logrotate-stream/bin/logrotate-stream",
      "./logs/caracAL.log.jsonl",
      "--keep",
      "3",
      "--size",
      "4500000",
    ],
    ["node", "./standalones/LogPrinter.js"],
  ])},
  web_app: {
    ${ezpz("web_app.enable_bwi", false)},
    ${ezpz("web_app.enable_minimap", false)},
    ${ezpz("web_app.expose_CODE", false)},
    ${ezpz("web_app.expose_TYPECODE", false)},
    ${ezpz("web_app.port", 9024)}
  },
  characters: {
${Object.entries(characters)
  .map(
    ([cname, cconf]) => `    ${JSON.stringify(cname)}:{
      realm: ${fallback(cconf.realm, "EUI")},
      ${
        cconf.typescript
          ? "typescript: " + JSON.stringify(cconf.typescript)
          : "script: " + fallback(cconf.script, "caracAL/examples/crabs.js")
      },
      enabled: ${fallback(cconf.enabled, false)},
      version: ${fallback(cconf.version, 0)}
    }`,
  )
  .join(",\n")}
  }
};
`;
}

async function interactive() {
  try {
    await fs.access("./config.js", constants.R_OK);
    console.log("config file exists. lets get started!");
  } catch (e) {
    console.warn("config file does not exist. lets fix that!");
    console.log("first we need to log you in");
    await prompt_new_cfg();
    console.log("config file created. lets get started!");
    console.log("(you can change any choices you made in config.js)");
  }
}

module.exports = { make_auth, interactive, prompt_new_cfg, make_cfg_string };
