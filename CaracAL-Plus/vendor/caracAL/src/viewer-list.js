"use strict";

/** The web interface adds a viewer again with every message of his and removes them by number, so that some stay for ever. Here each is in the list once and leaves it. */
function oneEntryPerViewer(Interface, Publisher) {
  const joined = Publisher.prototype.clientJoined;
  Publisher.prototype.clientJoined = function (client) {
    if (!this.clients.includes(client)) joined.call(this, client);
  };
  Publisher.prototype.clientLeft = function (client) {
    const index = this.clients.indexOf(client);
    if (index >= 0) this.clients.splice(index, 1);
  };
  Interface.prototype.removeClient = function (client) {
    this.clients = this.clients.filter((other) => other && other !== client);
    this.publisher.clientLeft(client);
  };
}

module.exports = { oneEntryPerViewer };
