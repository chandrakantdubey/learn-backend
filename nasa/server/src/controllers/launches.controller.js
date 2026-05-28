import {
  createLaunchItem,
  deleteLaunchItem,
  launches,
} from "../models/launches.model.js";

export const getAllLaunches = (req, res) => {
  return res.status(200).json(Array.from(launches.values()));
};

export const createLaunch = (req, res) => {
  const launch = req.body;
  if (
    !launch.launchDate ||
    !launch.mission ||
    !launch.rocket ||
    !launch.target
  ) {
    return res.status(400);
  }
  createLaunchItem({
    ...launch,
    flightNumber: launches.size + 1,
    customers: ["ZTM", "NASA"],
    upcoming: true,
    success: true,
  });
  return res.status(201).json(launch);
};

export const deleteLaunch = (req, res) => {
  const id = req.body.id;
  const launch = deleteLaunchItem(id);
  return launch === null
    ? res.status(204).json({ msg: "No launch found" })
    : res.status(202).json({ id: id });
};
