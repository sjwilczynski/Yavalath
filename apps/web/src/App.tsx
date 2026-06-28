export default function App() {
  return (
    <div className="min-h-screen bg-table flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-felt rounded-2xl shadow-2xl flex flex-col items-center gap-8 p-8">
        <header className="text-center">
          <h1 className="text-5xl font-bold text-cell tracking-wide">
            Yavalath
          </h1>
          <p className="text-cell-edge mt-2 text-lg">
            A two-player abstract strategy game
          </p>
        </header>

        {/* Board slot — filled in Task 4 */}
        <div className="w-full aspect-square bg-table rounded-xl flex items-center justify-center">
          <span className="text-cell-edge text-sm">Board coming soon</span>
        </div>

        {/* Controls placeholder — filled in Task 5 */}
        <div className="flex gap-4">
          <button className="px-5 py-2 bg-cell text-table rounded-lg font-semibold hover:bg-cell-edge transition-colors">
            New Game
          </button>
          <button className="px-5 py-2 bg-cell text-table rounded-lg font-semibold hover:bg-cell-edge transition-colors">
            Undo
          </button>
        </div>
      </div>
    </div>
  );
}
