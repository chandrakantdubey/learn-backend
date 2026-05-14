const http = require("http");
const https = require("https");
const url = require("url");

const port = 3000;

// Function to get weather data from wttr.in
function getWeatherData(city) {
  return new Promise((resolve, reject) => {
    const encodedCity = encodeURIComponent(city);
    const apiUrl = `https://wttr.in/${encodedCity}?format=j1`;

    https
      .get(apiUrl, (res) => {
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

  return {
    location: {
      city: data.nearest_area[0].areaName[0].value,
      country: data.nearest_area[0].country[0].value,
    },
    current: {
      observationTime: current.observation_time,
      temperature: {
        fahrenheit: current.temp_F,
        celsius: current.temp_C,
      },
      feelsLike: {
        fahrenheit: current.FeelsLikeF,
        celsius: current.FeelsLikeC,
      },
      humidity: current.humidity,
      wind: {
        speed: current.windspeedMiles,
        direction: current.winddir16Point,
      },
      conditions: current.weatherDesc[0].value,
      visibility: current.visibility,
      pressure: current.pressure,
    },
    forecast: {
      maxTemperature: {
        fahrenheit: forecast.maxtempF,
        celsius: forecast.maxtempC,
      },
      minTemperature: {
        fahrenheit: forecast.mintempF,
        celsius: forecast.mintempC,
      },
      sunrise: forecast.astronomy[0].sunrise,
      sunset: forecast.astronomy[0].sunset,
    },
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/weather") {
    let body = "";

    req.on("data", (chunk) => {
      body += chunk.toString();
    });

    req.on("end", async () => {
      try {
        const { city } = JSON.parse(body);

        if (!city) {
          res.writeHead(400, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "City name is required" }));
          return;
        }

        console.log(`Getting weather for: ${city}`);

        const weatherData = await getWeatherData(city);
        const formattedWeather = formatWeatherData(weatherData);

        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify(formattedWeather));
      } catch (error) {
        console.error("Error:", error);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            error: "An error occurred while fetching weather data",
          }),
        );
      }
    });
  } else {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not Found" }));
  }
});

server.listen(port, () => {
  console.log(`Weather API server running on port ${port}`);
});
