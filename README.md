# Team Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/dimas8xz-debug/team-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/dimas8xz-debug/team-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete original 2D top-down soccer game, built for the make.fun
**Make the best soccer game** bounty. Five-a-side: lead the red team
against the blue team, dribble, pass and shoot, and score as many goals
as you can in a 90-second match.

Built for the [soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600) on make.fun.

## How to play

- **WASD / arrow keys** — move the controlled player (it switches
  automatically to the red player nearest the ball)
- **Space** — kick / shoot (aim with your movement direction)
- **X** — pass to the nearest teammate, leading them by their motion
- **Shift** — sprint (faster run, stronger kick)
- **P** — pause · **R** — restart (from the end screen, Space restarts)

Score in the blue goal on the right; the blue team attacks your goal on
the left. After every goal there is a short celebration, then kickoff.
When the 90-second clock hits zero the match ends with the final score:
win, lose or draw.

## The match

- **Pitch** — vivid striped grass with turf speckles, white markings,
  centre circle, penalty and goal boxes, corner arcs, two goals with
  nets and posts, plus a stadium around it: crowd stands, ad boards
  and floodlights
- **Teams** — 5 players each (goalkeeper, defenders, forwards) with
  shirt numbers and sashes, shadows, and living animation: running
  legs, swinging arms, breathing at idle, a kick swing, and a jumping
  goal celebration with raised arms; the controlled player gets a gold
  ring and marker
- **Ball physics** — friction, bounces off the walls and goal posts,
  dribbling by pushing the ball, shooting with power, and passing
- **AI** — teammates hold formation, make forward runs and support,
  opponents press hard, chase the ball, defend, dribble and shoot;
  goalkeepers track the ball and rush out to block
- **Goals** — a big "GOOOL!" banner with confetti bursting over the goal
- **HUD** — scoreboard (Merah vs Biru), match clock, best result saved
  in your browser
- **Sound** — small WebAudio effects for kicks and goals (no files)

## Run it

```
node serve.ts            # serves game/ on http://localhost:8080
```

Open http://localhost:8080 in a desktop browser. No network requests:
everything is plain files under game/.

## Screenshots

`?shot=start|play|end&seed=1` stages each scene deterministically
(see shots.json). The first screenshot by name is the cover.

## License

MIT — see LICENSE.
