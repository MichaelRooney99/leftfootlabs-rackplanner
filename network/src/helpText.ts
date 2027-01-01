// What each setting is, in the order someone new needs it: what it means,
// then what happens if they leave it alone.

export interface HelpText {
  title: string;
  what: string;
  blank: string;
  link?: string;
}

const VLAN = "https://en.wikipedia.org/wiki/Virtual_local_area_network";
const TAGGING = "https://en.wikipedia.org/wiki/IEEE_802.1Q";
const SUBNET = "https://en.wikipedia.org/wiki/Subnet";

export const HELP = {
  host: {
    title: "Runs on",
    what: "The machine this one lives inside, if it's a virtual machine. When that machine goes down, this does too.",
    blank: "It's its own physical box.",
  },
  native: {
    title: "Untagged VLAN",
    what: "Traffic that arrives with no tag goes in this VLAN. Most devices never tag anything, so it's the VLAN for whatever you plug in. Also called the native VLAN, or the PVID.",
    blank: "VLAN 1, the same as every port out of the box.",
    link: TAGGING,
  },
  member: {
    title: "Tagged or untagged",
    what: "Tagged lets another VLAN share this cable, labeled so the other end can tell them apart. Use it between switches, and to a router or access point. Untagged sends it out with no label.",
    blank: "The VLAN isn't on this port, and its traffic is dropped here.",
    link: TAGGING,
  },
  speed: {
    title: "Speed",
    what: "How fast this port can go. A cable runs at the speed of its slower end.",
    blank: "The two ends work it out themselves.",
  },
  vlan: {
    title: "Number",
    what: "A VLAN splits one switch into separate networks. Every device that carries this VLAN has to use the same number, from 1 to 4094.",
    blank: "Everything is in VLAN 1, one network where every device can reach every other.",
    link: VLAN,
  },
  subnet: {
    title: "Subnet",
    what: "The range of addresses on this network, like 192.168.20.0/24. Each network needs its own. The /24 means the first three numbers stay the same, which leaves room for 254 devices.",
    blank: "Your router picks one, often 192.168.1.0/24.",
    link: SUBNET,
  },
  gateway: {
    title: "Gateway",
    what: "The address devices send to when they want something outside their own network. It's your router, usually the first address in the range.",
    blank: "Devices learn it from the router when they get an address.",
  },
  wan: {
    title: "WAN side",
    what: "The addresses between your router and the one before it, if you have two. It can't be the same range as any network behind your router.",
    blank: "Fine if your router connects straight to the internet.",
    link: SUBNET,
  },
  wlanVlan: {
    title: "Wi-Fi VLAN",
    what: "Everyone who joins this Wi-Fi network lands in this VLAN. Every switch port between here and the router has to carry it.",
    blank: "They land in whatever VLAN the access point's own cable is in.",
    link: VLAN,
  },
} satisfies Record<string, HelpText>;

export type HelpTopic = keyof typeof HELP;
