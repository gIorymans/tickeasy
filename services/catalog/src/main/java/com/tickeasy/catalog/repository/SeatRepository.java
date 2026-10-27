package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Seat;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SeatRepository extends MongoRepository<Seat, ObjectId> {
  List<Seat> findBySeatMapId(ObjectId seatMapId);

  List<Seat> findBySeatMapIdIn(List<ObjectId> seatMapIds);

  List<Seat> findBySeatMapIdAndZoneId(ObjectId seatMapId, String zoneId);

  long deleteBySeatMapId(ObjectId seatMapId);
}
