-- Each row represents a fictional operation relative to first startup.
INSERT INTO work_orders (request_id,title,area,assignee,due_on,priority,status,progress)
VALUES
 (gen_random_uuid(),'Ensamble de módulo hidráulico','assembly','Equipo Alfa',current_date + 2,'high','in_progress',65),
 (gen_random_uuid(),'Ajuste de línea de empaque','maintenance','Equipo Delta',current_date - 3,'critical','blocked',30),
 (gen_random_uuid(),'Inspección dimensional de lote 24','quality','Equipo Sigma',current_date + 1,'normal','in_progress',85),
 (gen_random_uuid(),'Corte de perfiles para bastidores','production','Equipo Alfa',current_date + 4,'normal','planned',0),
 (gen_random_uuid(),'Calibración de prensa principal','maintenance','Equipo Delta',current_date + 7,'high','planned',0),
 (gen_random_uuid(),'Validación de torque en estación 2','quality','Equipo Sigma',current_date - 1,'normal','completed',100),
 (gen_random_uuid(),'Armado de transportador de banda','assembly','Equipo Beta',current_date + 5,'normal','in_progress',45),
 (gen_random_uuid(),'Fabricación de soportes serie B','production','Equipo Beta',current_date - 1,'high','in_progress',55),
 (gen_random_uuid(),'Pruebas de presión de válvulas','quality','Equipo Sigma',current_date + 2,'normal','planned',0),
 (gen_random_uuid(),'Montaje de sensores de línea','assembly','Equipo Beta',current_date + 2,'high','completed',100),
 (gen_random_uuid(),'Preparación de piezas mecanizadas','production','Equipo Alfa',current_date + 3,'normal','in_progress',70),
 (gen_random_uuid(),'Cambio de rodamientos del motor','maintenance','Equipo Delta',current_date + 6,'normal','completed',100);

INSERT INTO order_events (order_id,status,progress,note)
SELECT id,status,progress,CASE WHEN status = 'blocked' THEN 'A la espera del repuesto de la banda.' ELSE 'Estado inicial de la demostración.' END
FROM work_orders ORDER BY id;

INSERT INTO stock_items (sku,name,unit,reorder_point,on_hand)
VALUES ('MAT-001','Rodamiento 6204','unid.',12,6), ('MAT-002','Perfil de acero 40 × 40','m',30,58),
 ('MAT-003','Tornillo M8 zincado','unid.',100,480), ('MAT-004','Sensor inductivo M12','unid.',8,0),
 ('MAT-005','Aceite hidráulico ISO 46','L',15,24), ('MAT-006','Junta hidráulica de 25 mm','unid.',20,19),
 ('MAT-007','Banda transportadora de 500 mm','m',5,12), ('MAT-008','Lámina galvanizada de 2 mm','unid.',10,36);

INSERT INTO stock_movements (request_id,item_id,kind,quantity,balance_after,note)
SELECT gen_random_uuid(),id,'receipt',on_hand,on_hand,'Saldo inicial de la demostración.'
FROM stock_items WHERE on_hand > 0;
