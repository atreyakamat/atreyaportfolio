/** Says what went wrong, instead of leaving a black or blank page. */
export default function Trouble({ title, text }: { title: string; text: string }) {
  return (
    <div role="alert" className="absolute inset-0 z-50 grid h-dvh place-items-center bg-asphalt p-6 text-center text-paint">
      <div className="flex max-w-md flex-col items-center gap-4">
        <h1 className="title">{title}</h1>
        <p className="text-xl text-chalk">{text}</p>
        <button className="option option-on font-bold" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    </div>
  );
}
