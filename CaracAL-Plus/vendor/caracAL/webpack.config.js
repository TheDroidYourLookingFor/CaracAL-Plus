const path = require("node:path");
const WebpackWatchedGlobEntries = require("webpack-watched-glob-entries-plugin");

module.exports = {
  mode: "none",
  entry: WebpackWatchedGlobEntries.getEntries(
    [
      path.resolve(__dirname, "TYPECODE/**/*.ts"),
    ],
    {
      ignore: "**/*.lib.ts",
    },
  ),
  plugins: [new WebpackWatchedGlobEntries()],
  module: {
    rules: [
      {
        test: /\.ts$/,
        include: [path.resolve(__dirname, "TYPECODE")],
        use: "ts-loader",
      },
    ],
  },
  resolve: {
    extensions: [".ts", ".tsx", ".js"],
  },
  output: {
    path: path.resolve(__dirname, "TYPECODE.out"),
    clean: true,
  },
};
