# Don't Smash the Fruit!

A simple browser-based game where you control a little guy with a basket to catch falling fruits before they hit the ground.

## How to Play

1. Open `index.html` in your web browser
2. Use the left and right arrow keys to move the character
3. Catch the falling fruits with your basket
4. Don't let any fruit hit the ground, or it's game over!
5. Bounce the balloon on your head to keep it in the air
6. Press SPACE to restart after game over

## Scoring

### Fruits
- Smaller fruits are worth more points (up to ~25 points for the smallest)
- Larger fruits are worth fewer points (as low as ~12 points for the largest)
- The smaller the fruit, the more challenging it is to catch, but the more rewarding!

### Balloon Bonus
- Every 5 balloon bounces: +50 points

## Level System

- Start at Level 1
- Catch 10 fruits to advance to Level 2
- Each subsequent level requires 5 more fruits than the previous level
- As levels increase:
  - Fruits fall faster
  - Fruits appear more frequently
  - Powerups appear slightly more often
- Your current level and progress are displayed at the top of the screen

## Leaderboard

- The game keeps track of the top 5 highest scores
- When you get a high score, you can enter your initials (up to 3 letters)
- The leaderboard shows rank, initials, score, and level reached
- Scores are saved between game sessions using browser localStorage
- Try to get your name on the leaderboard!

## Powerups

Special powerups occasionally fall from the sky:
- 🚀 Rocket Boost: Doubles your movement speed for 5 seconds
- 📏 Big Basket: Doubles the width of your basket for 5 seconds, making it easier to catch fruit

## Game Features

- Simple controls
- Character with a basket instead of a cart
- Different fruit types with varying point values based on size
- Balloon that needs to be bounced on your head for bonus points
- Character slides slightly when stopping (momentum)
- Progressive level system that increases difficulty
- Leaderboard system that saves high scores between games
- Celebration messages:
  - Character celebrates after every 5 fruits caught in a row with different messages
  - Character waves his arm when celebrating
- Powerups that enhance your abilities temporarily
- Game over screen with final score

Enjoy the game!
