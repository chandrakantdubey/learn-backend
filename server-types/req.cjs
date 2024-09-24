const https = require("https");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

// Function to prompt user for city
function getUserCity() {
  return new Promise((resolve) => {
    rl.question("Enter your city name: ", (city) => {
      resolve(city.trim());
    });
  });
}

// Function to get weather data from wttr.in
function getWeatherData(city) {
  return new Promise((resolve, reject) => {
    const encodedCity = encodeURIComponent(city);
    const url = `https://wttr.in/${encodedCity}?format=j1`;

    https
      .get(url, (res) => {
        let data = "";
        res.on("data", (chunk) => {
          data += chunk;
        });
        res.on("end", () => {
          try {
            const weatherData = JSON.parse(data);
            resolve(weatherData);
          } catch (error) {
            reject(`Error parsing weather data: ${error.message}`);
          }
        });
      })
      .on("error", (error) => {
        reject(`Error getting weather data: ${error.message}`);
      });
  });
}

// Function to format weather data
function formatWeatherData(data) {
  const current = data.current_condition[0];
  const forecast = data.weather[0];

  return `
Current Weather for ${data.nearest_area[0].areaName[0].value}, ${data.nearest_area[0].country[0].value}
As of: ${current.observation_time}

Temperature: ${current.temp_F}°F (${current.temp_C}°C)
Feels Like: ${current.FeelsLikeF}°F (${current.FeelsLikeC}°C)
Humidity: ${current.humidity}%
Wind: ${current.windspeedMiles} mph from ${current.winddir16Point}
Conditions: ${current.weatherDesc[0].value}
Visibility: ${current.visibility} miles
Pressure: ${current.pressure} mb

Today's Forecast:
Max Temperature: ${forecast.maxtempF}°F (${forecast.maxtempC}°C)
Min Temperature: ${forecast.mintempF}°F (${forecast.mintempC}°C)
Sunrise: ${forecast.astronomy[0].sunrise}
Sunset: ${forecast.astronomy[0].sunset}
  `;
}

// Main function to orchestrate the process
async function getLocalWeather() {
  try {
    const city = await getUserCity();
    console.log(`Getting weather for: ${city}`);

    const weatherData = await getWeatherData(city);
    const formattedWeather = formatWeatherData(weatherData);
    console.log(formattedWeather);
  } catch (error) {
    console.error("Error:", error);
  } finally {
    rl.close();
  }
}

// Run the script
getLocalWeather();
