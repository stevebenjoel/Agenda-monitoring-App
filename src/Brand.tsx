const logo = new URL("../backend/agenda-monitor.png", import.meta.url).href;

export default function Brand() {
  return (
    <img
      src={logo}
      width={460}
      height={184}
      alt="Agenda 2063 Monitor"
      className="monitorLogo"
    />
  );
}
