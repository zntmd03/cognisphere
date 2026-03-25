# Backend API for Connect The Memories

- [Routes](#routes)
- [Games](#games)
- [Getting Started](#getting-started)
- [Usage](#usage)

## Routes

| Routes                                                                                                                                                             | Type | Inputs                      |
|--------------------------------------------------------------------------------------------------------------------------------------------------------------------|------|-----------------------------|
| [/api/auth/create_account](https://github.com/Connect-The-Memories/connect-the-memories-backend/blob/c7c89716943adb24c80af25f084e998add14755e/auth/routes.py#L38)  | POST | Email, Password, ETC        | 
| [/api/auth/delete_account](https://github.com/Connect-The-Memories/connect-the-memories-backend/blob/c7c89716943adb24c80af25f084e998add14755e/auth/routes.py#L126) | POST | Token ID from Active User   |
| [/api/auth/logging_in](https://github.com/Connect-The-Memories/connect-the-memories-backend/blob/c7c89716943adb24c80af25f084e998add14755e/auth/routes.py#L77)      | POST | Email, Password             |
| [/api/auth/logout](https://github.com/Connect-The-Memories/connect-the-memories-backend/blob/c7c89716943adb24c80af25f084e998add14755e/auth/routes.py#L97)          | POST | None                        |  
| [/api/auth/reset_password](https://github.com/Connect-The-Memories/connect-the-memories-backend/blob/c7c89716943adb24c80af25f084e998add14755e/auth/routes.py#L107) | POST | Email                       |

## Games

### Number Logic Game

A mathematical sequence prediction game that trains logical reasoning skills through progressively challenging number patterns.

**API Endpoints:**
- `POST /api/number-logic/new-problem` - Generate a new problem
- `POST /api/number-logic/check-answer` - Check user's answer
- `GET /api/number-logic/difficulty-levels` - Get available difficulty levels
- `GET /api/number-logic/examples` - Get example problems

**Difficulty Levels:**
- **Very Easy**: Addition (+n), Subtraction (-n)
- **Easy**: Multiplication (×n), Division (/n)
- **Medium**: Alternating Addition/Subtraction
- **Hard**: Square Patterns, Fibonacci Sequences
- **Very Hard**: Compound Rules, Position-Based Rules

For detailed documentation, see [games/README.md](games/README.md).

### Speed Listening Game

A cognitive training game that enhances auditory processing speed, attention switching, and working memory through sound sequence memorization.

**API Endpoints:**
- `POST /api/speed-listening/new-game` - Start a new game
- `POST /api/speed-listening/check-answer` - Submit user's answer
- `GET /api/speed-listening/statistics` - Get game statistics
- `GET /api/speed-listening/sounds` - Get available sound information
- `POST /api/speed-listening/reset` - Reset game state
- `GET /api/sounds/<sound_id>` - Stream sound files

**Difficulty Levels:**
- **Easy**: 3 sounds (6 seconds total)
- **Medium**: 4 sounds (8 seconds total)
- **Hard**: 5 sounds (10 seconds total)

For detailed documentation, see [games/SPEED_LISTENING_README.md](games/SPEED_LISTENING_README.md).

## Getting Started

Here are the requirments and instructions to get this backend to run locally.

### Prerequisites

- Python 3<
- Pipenv

    ```bash
    pip install pipenv
    ```

- ```.env``` and ```serviceAccount.json``` from @Dossr-NK
- Prior to installation, make sure ```.env``` and ```serviceAccount.json``` are in the correct folders as followed (this uses a temporary project that will be deleted once prototype is mostly completed):

![file_structure](/images/file_structure.png)

### Installation

1. Clone the repo

  ```bash
  git clone https://github.com/Connect-The-Memories/connect-the-memories-backend.git
  ```

2. Install packages using pipenv

  ```bash
  pipenv install
  ```

3. Access the pipenv shell

  ```bash
  pipenv shell
  ```

### Usage

Once you ahve completed installing the repo and running the installation commands. All that is left is to run flask (make sure to run it in the pipenv shell):

```bash
flask run
```
